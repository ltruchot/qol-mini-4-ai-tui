// One scanner per Markdown document. Both delimiter lines count as code.
export function fences(): (line: string) => boolean {
  let open = "";
  return (line) => {
    const marker = /^ {0,3}(`{3,}|~{3,})/u.exec(line)?.[1];
    if (open !== "") {
      if (line.trim().startsWith(open) && marker === line.trim()) open = "";
      return true;
    }
    if (marker === undefined) return false;
    open = marker;
    return true;
  };
}
