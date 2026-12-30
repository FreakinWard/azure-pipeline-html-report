interface Report {
  name: string;
  _links?: { self?: { href?: string } };
}

interface TimelineRecord {
  id: string;
  parentId?: string;
  type: string;
  order?: number;
  attempt?: number;
}

type LoadTimeline = (timelineId: string) => Promise<{ records: TimelineRecord[] }>;

const LEVELS = ["Stage", "Phase", "Job", "Task"];

// Azure returns reports in no useful order, but each report's link names the step that published it:
// .../builds/{build}/{timeline}/{step}/attachments/... A retried stage has its own timeline.
export async function sortInRunOrder<T extends Report>(reports: T[], loadTimeline: LoadTimeline): Promise<T[]> {
  try {
    const steps = reports.map(report => /\/builds\/\d+\/([^/]+)\/([^/]+)\/attachments\//i.exec(report._links?.self?.href ?? ""));
    const timelineIds = [...new Set(steps.filter(step => step).map(step => step[1]))];
    const timelines = await Promise.all(timelineIds.map(id => loadTimeline(id)));
    const records = new Map<string, TimelineRecord>();
    timelines.forEach(timeline => timeline.records.forEach(record => records.set(record.id, record)));

    return reports
      .map((report, index) => ({ report, position: getPosition(records, steps[index]?.[2]) }))
      .sort((a, b) => comparePositions(a.position, b.position) || (a.position ? compareNames(a.report, b.report) : 0))
      .map(({ report }) => report);
  } catch (error) {
    console.warn("Could not sort the reports, so they are shown in the order Azure returned them.", error);
    return reports;
  }
}

// The order of the step's stage, phase, job and task, then the attempt.
function getPosition(records: Map<string, TimelineRecord>, stepId: string): number[] | undefined {
  if (!records.has(stepId)) return undefined;
  const orders = LEVELS.map(() => 0);
  let attempt = 1;
  for (let record = records.get(stepId); record; record = records.get(record.parentId)) {
    orders[LEVELS.indexOf(record.type)] = record.order ?? 0;
    attempt = Math.max(attempt, record.attempt ?? 1);
  }
  return [...orders, attempt];
}

// Reports with no known position go last.
function comparePositions(a?: number[], b?: number[]): number {
  if (!a || !b) return Number(!a) - Number(!b);
  return a.map((value, level) => value - b[level]).find(difference => difference !== 0) ?? 0;
}

function compareNames(a: Report, b: Report): number {
  return a.name.localeCompare(b.name, undefined, { numeric: true });
}
