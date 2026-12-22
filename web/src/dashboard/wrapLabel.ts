// Splits a category label into lines of at most `maxChars` characters for the chart's X axis.
// Words are kept whole; a word longer than the limit is cut into pieces. Only layout, never the label text.
export function wrapLabel(label: string, maxChars = 11): string[] {
  const lines: string[] = [];
  let current = "";
  for (const word of label.split(/\s+/).filter((w) => w !== "")) {
    let rest = word;
    while (rest.length > maxChars) {
      if (current !== "") {
        lines.push(current);
        current = "";
      }
      lines.push(rest.slice(0, maxChars));
      rest = rest.slice(maxChars);
    }
    if (current === "") current = rest;
    else if (`${current} ${rest}`.length <= maxChars) current = `${current} ${rest}`;
    else {
      lines.push(current);
      current = rest;
    }
  }
  if (current !== "") lines.push(current);
  return lines.length > 0 ? lines : [label];
}
