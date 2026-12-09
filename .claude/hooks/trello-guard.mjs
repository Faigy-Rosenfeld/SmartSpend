const GUARDED_ACTIONS = new Set(["archive", "delete", "remove"]);

const readStdin = async () => {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
};

const event = JSON.parse((await readStdin()) || "{}");
const action = String(event.tool_input?.action ?? "").toLowerCase();

if (GUARDED_ACTIONS.has(action) || action.startsWith("delete")) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "ask",
        permissionDecisionReason: `Trello "${action}" requires the owner's approval (${event.tool_name}).`,
      },
    }),
  );
}
