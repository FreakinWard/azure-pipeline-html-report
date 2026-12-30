# Pipelines

![Pipeline flow: a pull request is built and tested; merging to main builds, deploys Dev and runs the E2E tests; a new version then waits for approval before Prod](docs/pipeline-flow.svg)

Drawn with [archify](https://github.com/tt-a1i/archify) from `docs/pipeline-flow.workflow.json`. Change that file and export the image again when the flow changes.

| Pipeline | File | Runs |
| --- | --- | --- |
| `html-viewer-build` | `azure-pipelines-build.yml` | On every pull request. Builds, tests and packages; never publishes. |
| `html-viewer-release` | `azure-pipelines-release.yml` | On merges to `main`: Build → Dev → Prod. |
| `html-viewer-e2e` | `azure-pipelines-e2e.yml` | Started by the Dev stage, and monthly. Uses the installed dev extension. |

## Releasing

[semantic-release](https://github.com/semantic-release/semantic-release) sets the version from the commit titles on `main` since the last release tag. Don't edit version numbers: the pipeline writes them into the packages, and ignores the ones in the files.

| Title | Next version after 1.3.1 |
| --- | --- |
| `fix: ...` or `perf: ...` | 1.3.2 |
| `feat: ...` | 1.4.0 |
| `feat!: ...`, or a `BREAKING CHANGE:` note | 2.0.0 |
| `docs: ...`, `ci: ...`, `chore: ...` and other types | No release |

1. Give your commits and the pull request titles like these. The title becomes the commit title on `main` when you squash. [commitlint](https://commitlint.js.org) checks the commits in the build and the title in the `semantic-pr-title` GitHub workflow, which runs again when you edit the title. It also checks each commit on your machine once you've run `npm install`.
2. Merge to `main`. Dev publishes the private "Html Viewer Dev" extension and tests it on Linux and Windows. Its version is `1.4.<seconds since 1970>`, new on every deploy, and its description names the release it leads to.
3. Approve Prod on the newest run. It publishes, tags the commit, for example `v1.3.2`, and creates a GitHub Release with notes from the commit titles. Prod is skipped when no release is due.

A published version can't be rolled back. To undo one, publish a higher version.

To run by hand, choose `dev-only` or `full-ci` under **Manual Deployment**.

## Setup

- Environments `Dev` and `Prod`, with an approval on `Prod`.
- Service connection `Marketplace_AwardedSolutions`: workload identity federation, no stored password. Its identity is a Contributor on the AwardedSolutions publisher and has only the Reader role on its own resource group. To add it, run the release pipeline once: the failed Dev step prints the ID to enter on the Members page. Only `html-viewer-release` may use it.
- `main` takes changes only through pull requests that pass `html-viewer-build` and `semantic-pr-title`.
- Service connection `FreakinWard-GitHub`: the Azure Pipelines GitHub app. Prod uses it to push the release tag and create the GitHub Release. `html-viewer-release` must be permitted to use it.
- The project's build service may queue `html-viewer-e2e`.
- "Html Viewer Dev" is shared with, and installed in, the organization that runs these pipelines.
