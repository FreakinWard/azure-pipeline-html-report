const tl = require('azure-pipelines-task-lib/task');
const globby = require('globby');
const { readFileSync, writeFileSync, statSync } = require('fs');
const { resolve, basename, dirname } = require('path');
const dashify = require('dashify');

function addTaskAttachment(attachmentProps) {
  tl.addAttachment(attachmentProps.type, attachmentProps.name, attachmentProps.path);
}

async function run() {
  try {
    const { parse, serialize } = await import('parse5');
    const reportInputPath = tl.getPathInput('reportDir', true, false);
    const isDir = statSync(reportInputPath).isDirectory();
    let files = [];
    let summaryPath;

    if (isDir) {
      // Keep Windows separators and literal folder names out of the glob pattern.
      files = globby.sync('**/*.{html,htm,HTML,HTM}', { cwd: reportInputPath, absolute: true });
      summaryPath = resolve(reportInputPath, 'summary.json'); // Place summary in the directory
    } else {
      files = [reportInputPath]; // Single file case
      summaryPath = resolve(dirname(reportInputPath), 'summary.json'); // Place summary in the directory containing the file
    }

    const fileProperties = [];
    const summaryProperties = {
      name: generateSummaryName(),
      type: 'report-html-summary',
      path: summaryPath
    };

    files.forEach(file => {
      tl.debug(`Reading report ${file}`);
      const fileContent = readFileSync(file, 'utf8');
      writeFileSync(file, serialize(parse(fileContent)));

      const attachmentProperties = {
        name: generateAttachmentName(basename(file), isDir),
        type: 'report-html',
        path: file
      };

      fileProperties.push(attachmentProperties);
      addTaskAttachment(attachmentProperties);
    });

    // Save the summary file
    writeFileSync(summaryPath, JSON.stringify(fileProperties));
    addTaskAttachment(summaryProperties);
  } catch (error) {
    tl.setResult(tl.TaskResult.Failed, error.message);
  }
}

function generateAttachmentName(fileName, isDirectory) {
  const jobName = dashify(tl.getVariable('Agent.JobName'));
  const stageName = dashify(tl.getVariable('System.StageDisplayName'));
  const stageAttempt = tl.getVariable('System.StageAttempt');
  const useFilenamesAsTabHeaders = tl.getBoolInput('useFilenameTabs', true);
  let tabName;
  if (isDirectory && useFilenamesAsTabHeaders) {
    tabName = basename(fileName)
  } else {
    tabName = tl.getInput('tabName', false) || 'Html-Report';
  }

  return `${tabName}~${jobName}~${stageName}~${stageAttempt}~${fileName}`;
}

function generateSummaryName() {
  const jobName = dashify(tl.getVariable('Agent.JobName'));
  const stageName = dashify(tl.getVariable('System.StageDisplayName'));
  const stageAttempt = tl.getVariable('System.StageAttempt');
  const tabName = tl.getInput('tabName', false) || 'Html-Report';
  return `${tabName}~${jobName}~${stageName}~${stageAttempt}`;
}

run();