# Html Viewer (AwardedSolutions.azure-pipelines-html-report-awardedsolutions)

[![Build](https://dev.azure.com/aaronward/azure-pipeline-html-reports/_apis/build/status/html-viewer-release?branchName=main&stageName=Build&label=Build)](https://dev.azure.com/aaronward/azure-pipeline-html-reports/_build/latest?definitionId=35&branchName=main)
[![Dev](https://dev.azure.com/aaronward/azure-pipeline-html-reports/_apis/build/status/html-viewer-release?branchName=main&stageName=Dev&label=Dev)](https://dev.azure.com/aaronward/azure-pipeline-html-reports/_build/latest?definitionId=35&branchName=main)
[![Release](https://dev.azure.com/aaronward/azure-pipeline-html-reports/_apis/build/status/html-viewer-release?branchName=main&label=Release)](https://dev.azure.com/aaronward/azure-pipeline-html-reports/_build/latest?definitionId=35&branchName=main)
[![E2E](https://dev.azure.com/aaronward/azure-pipeline-html-reports/_apis/build/status/html-viewer-e2e?branchName=main&label=E2E)](https://dev.azure.com/aaronward/azure-pipeline-html-reports/_build/latest?definitionId=36&branchName=main)

An Azure DevOps extension that provides a task for publishing HTML formatted reports onto build and release pages.

## Using the extension

In order to see a report tab you must use the  `Publish HTML Report` task. This is a supporting task which adds HTML output from the build pipeline(s) for viewing.

- The task takes one mandatory parameter `reportDir` which should reference the HTML filename or directory to be published. The optional `tabName` parameter names the report's own tab, which is shown inside the `HTML Viewer` tab of the build. The `HTML Viewer` label itself is set by the extension and can't be changed from a pipeline.

- A single report only gets its own tab when you set `tabName`. Without it, the report is shown with no tab above it.

- Report tab names will use the filename rather than the `tabName` when a directory path has been provided for the `reportDir` parameter. This is the default behaviour and must be overridden by setting `useFilenameTabs` parameter is set to `false`.

- Report tabs follow the order of the stages, jobs and steps that published them. Files from the same step are sorted by name.

### Example YAML use

```YAML
steps:
  - task: PublishHtmlReport@1
    displayName: 'Publish HTML Report'
    inputs:
      reportDir: '$(ResultsPath)/reportName.html'
      useFilenameTabs: true
      tabName: MyReport
```

## Limitations and known issues

### HTML file compatibility

Due to the way this extension works, we recommend that any HTML files published operate as entirely self-contained, single page reports. External links or style sheets that are embedded in HTML files may not function within the Azure DevOps UI due to CORS restrictions. It is also not possible to use relative links in HTML reports that are published via the extension since these will not resolve to the build artifacts in Azure DevOps. Anchor links should work as expected.

### Large HTML reports

Very large reports (e.g. greater than 50MB) may cause the task to exhaust the default Node memory allocation (as per this reported [issue](https://github.com/blakyaks/azure-pipeline-html-reports/issues/13)), leading to the task failing and not uploading the report as an attachment. In order to work around this issue it may be necessary to add an additional step in your pipelines before the publish task is executed:

```yaml
- powershell: |
    # Set the NODE_OPTIONS environment variable
    echo "##vso[task.setvariable variable=NODE_OPTIONS]--max-old-space-size=8192"
  displayName: 'Set NODE_OPTIONS Environment Variable'
```

Note that large reports will also take an extended time to load in the UI and should be avoided where possible by breaking down the reports into smaller units.

## Development

### Build Instructions

To build the extension locally, run the following commands:

```bash
npm run build && npm run extension:package && npm run extension:publish
```

This will compile the source code, package the extension, and create a VSIX file that can be installed in Azure DevOps.

## Acknowledgments

This extension is based on the original [azure-pipeline-html-report](https://github.com/JakubRumpca/azure-pipeline-html-report) by Jakub Rumpca.

Special thanks to the BlakYaks team for their significant contributions to this project. This repository has incorporated many valuable improvements from the [blakyaks/azure-pipeline-html-reports](https://github.com/blakyaks/azure-pipeline-html-reports) fork, including Node.js 20 support, modern dependency updates, and various UI/UX enhancements. Their work has been instrumental in keeping this extension current and feature-rich.

## Changelog

Notes for v1.3.2 and later are on [GitHub Releases](https://github.com/FreakinWard/azure-pipeline-html-report/releases).

### v1.3.1 (2026-12-29)

- Added Node 24 support, contributed by [buchk](https://github.com/buchk) in [#11](https://github.com/FreakinWard/azure-pipeline-html-report/pull/11)
- Removed Node 10 and Node 16 support. Agent version 4.248.0 or later is now required

### v1.3.0 (2025-06-07)

- Added Node 16 and Node 20 support, and kept Node 10
- Brought in the BlakYaks fork's changes up to its own v1.3.0, listed [below](#changes-from-the-blakyaks-fork)
- Versions 1.0.21 to 1.0.23, published earlier the same day, contain the same task

### v1.0.18 to v1.0.20 (2024-11-23)

- Versions 1.0.18 and 1.0.19 moved the task to Node 20. Version 1.0.20 moved it back to Node 10

### v1.0.17 (2024-11-03)

- Added the open source license

### v1.0.9 to v1.0.16 (May 2023)

- First versions published from this repository
- Fixed tab names in multi-stage pipelines, so the name you pass is shown
- Fixed the spacing of the report tab

### v1.0.0 to v1.0.8 (December 2020 to January 2021)

- Original versions by Jakub Rumpca

## Changes from the BlakYaks fork

These version numbers belong to the [BlakYaks fork](https://github.com/blakyaks/azure-pipeline-html-reports). All of these changes reached this extension in v1.3.0.

### BlakYaks v1.3.0 (2025-01-23)

- Addresses multiple CSS issues including [this](https://github.com/blakyaks/azure-pipeline-html-reports/issues/15) reported issue
- Added functionality as per this [feature request](https://github.com/blakyaks/azure-pipeline-html-reports/issues/14) so that the tabs are not shown in the UI when only one report is provided
- Updates task so that upper cased HTML/HTM files will also be imported if present

### BlakYaks v1.2.1 (2024-11-15)

- Added support for setting tab names automatically based on filename when scanning directories for reports as per this [feature request](https://github.com/blakyaks/azure-pipeline-html-reports/issues/4)
- Removed the stage attempt badge for initial job runs

### BlakYaks v1.2.0 (2024-11-14)

- Addresses this [issue](https://github.com/blakyaks/azure-pipeline-html-reports/issues/2) which was carried over from the original source project. The `reportDir` property now supports both directory and file paths; if a directory is specified, all `*.html` and `*.htm` files in that directory will be displayed. An example is shown below:

```yaml
- task: PublishHtmlReport@1
  displayName: Publish Directory Reports
  condition: succeededOrFailed()
  inputs:
    reportDir: 'cypress/reports'
    tabName: 'E2E ${{ parameters.region }}-${{ parameters.slotName }}'
```

### BlakYaks v1.1.1 (2024-11-05)

This version came from the BlakYaks fork of the [AwardedSolutions](https://github.com/FreakinWard/azure-pipeline-html-report) release. It supports Node 16 and Node 20 runners, removing the deprecation notice displayed during pipeline runs.

Task names and inputs were maintained to simplify update from previous releases.

```yaml
- task: PublishHtmlReport@1
  displayName: Publish E2E Test Report
  condition: succeededOrFailed()
  inputs:
    reportDir: 'cypress/reports/index.html'
    tabName: 'E2E ${{ parameters.region }}-${{ parameters.slotName }}'
```
