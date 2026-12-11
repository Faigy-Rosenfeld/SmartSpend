import { pathToFileURL } from "node:url";

const MIN_TEST_LINES = 5;
const MIN_BUILD_LINES = 3;
const MIN_LINT_LINES = 1;

const HEADER_PATTERN = /^REPORT\s+\S+\s*\|\s*(backend-dev|web-dev|android-dev|qa|cto)\s*\|\s*([A-Z]+)/m;
const DEV_AGENTS = new Set(["backend-dev", "web-dev", "android-dev"]);
const DONE_AGENTS = new Set([...DEV_AGENTS, "cto"]);
const COUNT_LINE_PATTERN = /\b\d+\s+(passed|failed)\b/i;
const DEV_CHECK_PATTERNS = [
  /^Dev REPORT check:\s*ok\s*\(\s*[^)]*[0-9a-f]{24}[^)]*\)/im,
  /^Dev REPORT check: n\/a \(human card\)\s*$/m,
];
const FENCE_OPEN_PATTERN = /^```[\w+-]*\s*$/;
const FENCE_CLOSE_PATTERN = /^```\s*$/;
const LINT_NOT_CONFIGURED_PATTERN = /^Lint:\s*not configured:\s*\S+/m;
const BUILD_NOT_CONFIGURED_PATTERN = /^Build: not configured \(docs-only card\)\s*$/m;
const BUILD_ESCAPES = { qa: BUILD_NOT_CONFIGURED_PATTERN };
const GUARDED_ACTIONS = new Set(["add_comment", "update_comment"]);

const nonEmpty = (line) => line.trim() !== "";

export const findHeader = (text) => {
  const match = HEADER_PATTERN.exec(String(text ?? ""));
  return match ? { line: match[0], agent: match[1], keyword: match[2] } : null;
};

const reportKind = (header) => {
  if (!header) return null;
  if (DONE_AGENTS.has(header.agent) && header.keyword === "DONE") return "dev";
  if (header.agent === "qa" && header.keyword === "PASS") return "qa";
  if (header.agent === "cto" && header.keyword === "APPROVED") return "cto";
  return null;
};

const checkFencedOutput = (lines, start, label, minLines) => {
  const openIndex = lines.findIndex((line, index) => index > start && nonEmpty(line));
  if (openIndex === -1 || !FENCE_OPEN_PATTERN.test(lines[openIndex].trim())) {
    return { errors: [`${label}: output is not in a fenced block`], content: [] };
  }
  const closeIndex = lines.findIndex((line, index) => index > openIndex && FENCE_CLOSE_PATTERN.test(line.trim()));
  if (closeIndex === -1) return { errors: [`${label}: fenced block is not closed`], content: [] };
  const content = lines.slice(openIndex + 1, closeIndex).filter(nonEmpty);
  const errors = content.length < minLines
    ? [`${label}: fenced output has ${content.length} non-empty lines, need ${minLines}`]
    : [];
  return { errors, content };
};

const checkOutputSection = (lines, label, minLines, contentRule) => {
  const start = lines.findIndex((line) => line.startsWith(`${label}:`));
  if (start === -1) return [`${label}: missing "${label}: <command> (exit N)" line`];
  const errors = [];
  const exitMatch = lines[start].match(new RegExp(`^${label}:\\s*(.+?)\\s*\\(exit\\s+(\\d+)\\)\\s*$`));
  if (!exitMatch) errors.push(`${label}: missing "(exit N)"`);
  else if (exitMatch[2] !== "0") errors.push(`${label}: exit ${exitMatch[2]} is not 0`);
  const fenced = checkFencedOutput(lines, start, label, minLines);
  errors.push(...fenced.errors);
  if (fenced.errors.length === 0 && contentRule) errors.push(...contentRule(fenced.content));
  return errors;
};

const requireCountLine = (content) =>
  content.some((line) => COUNT_LINE_PATTERN.test(line)) ? [] : ["Tests: no pass/fail count line"];

const unlessNotConfigured = (notConfiguredPattern, text, check) =>
  notConfiguredPattern?.test(text) ? [] : check();

const checkLint = (text, lines) =>
  unlessNotConfigured(LINT_NOT_CONFIGURED_PATTERN, text, () =>
    checkOutputSection(lines, "Lint", MIN_LINT_LINES).length === 0
      ? []
      : ['Lint: need "(exit 0)" with fenced output or "not configured: <command looked for>"']);

const checkBuild = (kind, text, lines) =>
  unlessNotConfigured(BUILD_ESCAPES[kind], text, () => checkOutputSection(lines, "Build", MIN_BUILD_LINES));

const checkOutputs = (kind, text, lines) => [
  ...checkOutputSection(lines, "Tests", MIN_TEST_LINES, requireCountLine),
  ...checkBuild(kind, text, lines),
  ...checkLint(text, lines),
];

const checkDevReportLine = (text) =>
  DEV_CHECK_PATTERNS.some((pattern) => pattern.test(text))
    ? []
    : ['missing "Dev REPORT check: ok (<dev DONE comment id>)" or "Dev REPORT check: n/a (human card)"'];

export const validateReport = (text) => {
  const source = String(text ?? "");
  const kind = reportKind(findHeader(source));
  if (!kind) return { checked: false, errors: [] };
  const lines = source.split(/\r?\n/);
  const errors = [
    ...(kind === "dev" || kind === "qa" ? checkOutputs(kind, source, lines) : []),
    ...(kind === "qa" || kind === "cto" ? checkDevReportLine(source) : []),
  ];
  return { checked: true, errors };
};

const readStdin = async () => {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
};

const main = async () => {
  const event = JSON.parse((await readStdin()) || "{}");
  const toolName = String(event.tool_name ?? "");
  const action = String(event.tool_input?.action ?? "");
  if (!toolName.endsWith("trelloWriteCard") || !GUARDED_ACTIONS.has(action)) return;
  const text = event.tool_input?.text;
  const { errors } = validateReport(text);
  if (errors.length === 0) return;
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: `report-guard: ${findHeader(text).line} rejected: ${errors.join("; ")}. Fix the REPORT per your agent file and repost; never shorten or invent output.`,
      },
    }),
  );
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
