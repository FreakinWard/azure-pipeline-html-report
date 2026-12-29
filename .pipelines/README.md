# Pipelines

![Pipeline flow: a pull request is built and tested; merging to main builds, deploys Dev and runs the E2E tests; a new version then waits for approval before Prod](docs/pipeline-flow.svg)

Drawn with [archify](https://github.com/tt-a1i/archify) from `docs/pipeline-flow.workflow.json`. Change that file and export the image again when the flow changes.

| Pipeline | File | Runs |
| --- | --- | --- |
| `html-viewer-build` | `azure-pipelines-build.yml` | On every pull request. Builds, tests and packages; never publishes. |
| `html-viewer-release` | `azure-pipelines-release.yml` | On merges to `main`: Build → Dev → Prod. |
| `html-viewer-e2e` | `azure-pipelines-e2e.yml` | Started by the Dev stage, and monthly. Uses the installed dev extension. |

## Releasing

1. Raise the version in `azure-devops-extension.json`, `PublishHtmlReport/task.json`, `package.json` and `PublishHtmlReport/package.json`.
2. Merge to `main`. Dev publishes the private "Html Viewer Dev" extension and tests it on Linux and Windows.
3. Approve Prod. It is skipped when the version is already on the Marketplace.

A published version can't be rolled back. To undo one, publish a higher version.

To run by hand, choose `dev-only` or `full-ci` under **Manual Deployment**.

## Setup

- Environments `Dev` and `Prod`, with an approval on `Prod`.
- Service connection `Marketplace_AwardedSolutions`: workload identity federation, no stored password. Its identity is a Contributor on the AwardedSolutions publisher and has only the Reader role on its own resource group. To add it, run the release pipeline once: the failed Dev step prints the ID to enter on the Members page. Only `html-viewer-release` may use it.
- The project's build service may queue `html-viewer-e2e`.
- "Html Viewer Dev" is shared with, and installed in, the organization that runs these pipelines.
