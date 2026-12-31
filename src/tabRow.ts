const DEFAULT_TAB_NAME = "html-report";

// One report needs a tab row only when the pipeline author chose its name.
// The task names each report {tab}~{job}~{stage}~{attempt}~{file}. Reports from before v1.3.0 have no "~".
export function showsTabRow(reportNames: string[]): boolean {
  if (reportNames.length !== 1) return reportNames.length > 1;
  const [tabName, , , , fileName] = reportNames[0].split("~");
  return fileName !== undefined && tabName !== fileName && tabName.toLowerCase() !== DEFAULT_TAB_NAME;
}
