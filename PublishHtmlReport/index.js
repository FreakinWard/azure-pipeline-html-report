const tl = require('azure-pipelines-task-lib/task');
const globby = require('globby');
const { accessSync, constants, statSync } = require('fs');
const { basename } = require('path');
const dashify = require('dashify');

function addTaskAttachment(attachmentProps) {
  tl.addAttachment(attachmentProps.type, attachmentProps.name, attachmentProps.path);
}

function run() {
  try {
    const reportInputPath = tl.getPathInput('reportDir', true, false);
    const isDir = statSync(reportInputPath).isDirectory();
    let files = [];

    if (isDir) {
      // Keep Windows separators and literal folder names out of the glob pattern.
      files = globby.sync('**/*.{html,htm,HTML,HTM}', { cwd: reportInputPath, absolute: true });
    } else {
      files = [reportInputPath]; // Single file case
    }

    files.forEach(file => {
      tl.debug(`Reading report ${file}`);
      // The agent uploads the file later. Never write to it: another user may own it.
      accessSync(file, constants.R_OK);

      addTaskAttachment({
        name: generateAttachmentName(basename(file), isDir),
        type: 'report-html',
        path: file
      });
    });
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

run();