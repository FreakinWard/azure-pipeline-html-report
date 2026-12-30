# React version and azure-devops-ui

Checked on 2026-12-29.

## The problem

The HTML Viewer tab runs on React 16, which React 17 replaced in [October 2020](https://legacy.reactjs.org/blog/2020/10/20/react-v17.html). It is [no longer actively supported](https://endoflife.date/react). We can't simply upgrade it, because the tab is built with `azure-devops-ui`, [Microsoft's component library](https://developer.microsoft.com/en-us/azure-devops) for Azure DevOps extensions, and no version of that library, including the newest, officially accepts anything [newer than React 16](https://registry.npmjs.org/azure-devops-ui/2.283.0).

That leaves us with two choices that both carry risk:

- **Stay on React 16**, and depend on a version that is no longer developed.
- **Move to a newer React**, and use `azure-devops-ui` in a way Microsoft doesn't declare as supported.

### Why it matters

- **Security:** React 16.14.0, the version we use, has [**no known vulnerabilities**](https://osv.dev/list?q=react-dom&ecosystem=npm) today. The risk is a future one. React's policy is to [backport security fixes](https://react.dev/community/versioning-policy) to every affected major version, but 16 has had [no release since 2020](https://github.com/facebook/react/releases/tag/v16.14.0).
- **Other packages:** libraries are dropping React 16, for example [Material UI](https://mui.com/material-ui/getting-started/installation/), which limits what we can add or upgrade.
- **Cost of waiting:** each new major version can [remove functions](https://react.dev/blog/2024/04/25/react-19-upgrade-guide) that our code and `azure-devops-ui` use, so a later move is larger.

The security alerts in this repository are a separate problem. None come from React, and the Node 24 package upgrade resolves them without changing the React version.

## The strategy

1. **Now:** keep React 16 and finish the Node 24 package upgrade. It clears the security alerts and brings in `azure-devops-ui` 2.283.0, which has the [React 18 type updates](https://developer.microsoft.com/en-us/azure-devops/release-notes).
2. **Next:** move to React 18 in its own pull request, with an [npm override](https://docs.npmjs.com/cli/v11/configuring-npm/package-json). Test the tab in the Dev extension before merging. If it fails, stay on 16.
3. **Later:** move to React 19 when `azure-devops-ui` stops using [functions that React 19 removed](https://react.dev/blog/2024/04/25/react-19-upgrade-guide).
4. **Fallback:** replace `azure-devops-ui` if React 16 gets a vulnerability with no fix and React 18 doesn't work for us.

React 18 comes first because it builds today with no code changes and still has the older functions that React 19 removed.

### How to do the React 18 step

Set `react`, `react-dom`, `@types/react` and `@types/react-dom` to `^18`, then add this to the existing `overrides` in `package.json`:

```json
"azure-devops-ui": {
  "react": "$react",
  "react-dom": "$react-dom"
}
```

Then, in [`src/tabContent.tsx`](../src/tabContent.tsx), replace `ReactDOM.render` with [`createRoot`](https://react.dev/reference/react-dom/client/createRoot). React 18 still has `ReactDOM.render` but [deprecates it](https://react.dev/blog/2022/03/08/react-18-upgrade-guide), and React 19 [removes it](https://react.dev/blog/2024/04/25/react-19-upgrade-guide).

In the Dev extension, check that several reports show, that switching tabs changes the content, and that the browser console has no errors.

## The options compared

| Option | Benefit | Drawback |
| --- | --- | --- |
| Stay on React 16 | The newest version `azure-devops-ui` [declares support for](https://registry.npmjs.org/azure-devops-ui/2.283.0) | No longer developed |
| React 18 with an override | Small change; the library's types were [updated for it](https://developer.microsoft.com/en-us/azure-devops/release-notes) | Not declared as supported, so a library update could break it. React 18 is also [past active support](https://endoflife.date/react) |
| React 19 with an override | The [current React version](https://react.dev/versions) | Same risk, and [part of the library](https://unpkg.com/azure-devops-ui@2.283.0/Utils/ClipboardUtils.js) still uses functions [React 19 removed](https://react.dev/blog/2024/04/25/react-19-upgrade-guide) |
| Use a patched copy of `azure-devops-ui` | Works around the limit without waiting for Microsoft, as [EPAM did for React 18](https://github.com/epam/ado-delivery-gantt#project-notes-on-azure-devops-ui-usage-pattern) | We must maintain the copy and reapply the patch for every update. Its main fix, the missing `children` types, is now [in the official library](https://developer.microsoft.com/en-us/azure-devops/release-notes) |
| Replace `azure-devops-ui` | Removes the limit | We must match the Azure DevOps look and themes ourselves. We use its [tab bar](https://developer.microsoft.com/en-us/azure-devops/components/tabs), `Observer`, shared styles and a webpack loader for theme variables |

## Evidence

### Microsoft's position

Microsoft is moving toward newer React versions, but has published no date for full support.

- **January 2024:** Microsoft said the library [can't be upgraded separately](https://developercommunity.visualstudio.com/t/azure-devops-ui-doesnt-support-React-v1/10565285) from Azure DevOps itself, and that the upgrade was planned for that year.
- **July 2026:** version 2.276.0 [updated its type definitions](https://developer.microsoft.com/en-us/azure-devops/release-notes) for React 18.
- **December 2026:** the newest version, 2.283.0, still declares [React `^16.8.1`](https://registry.npmjs.org/azure-devops-ui/2.283.0) as its peer dependency.
- Requests for [React 17](https://github.com/microsoft/azure-devops-extension-sdk/issues/40) and [React 18](https://github.com/microsoft/azure-devops-extension-sample/issues/101) are still open on GitHub, with no Microsoft reply.

### What we tried

Each version was built in a scratch copy with the packages planned for the Node 24 upgrade. **Neither was run in a browser or in Azure DevOps**, so a passing build doesn't prove that the tab works.

| React | Type check and build | `npm audit` |
| --- | --- | --- |
| 18.3.1 | Pass, with no code changes | 0 findings |
| 19.3.1 | Fail: [`ReactDOM.render` was removed](https://react.dev/blog/2024/04/25/react-19-upgrade-guide) | 0 findings |

With React 19, the library's [clipboard helper](https://unpkg.com/azure-devops-ui@2.283.0/Utils/ClipboardUtils.js) also uses removed functions. We don't import it directly.

### How other extensions handle it

- **Patched copy, React 18:** EPAM's [ado-delivery-gantt](https://github.com/epam/ado-delivery-gantt) installs [its own modified copy](https://github.com/epam/ado-delivery-gantt/tree/main/libs) of `azure-devops-ui` 2.167.61, stored in the repository. It isn't a published package, and the repository was last updated in August 2024, before Microsoft's React 18 type updates. We don't recommend using it: the official 2.283.0 release already builds with React 18.
- **Override, React 19:** [azure-devops-project-scaffolder](https://github.com/Namoshek/azure-devops-project-scaffolder) uses `azure-devops-ui` 2.282 with React 19 through [the same kind of override](https://github.com/Namoshek/azure-devops-project-scaffolder/blob/HEAD/package.json).

### React 16's status

- The last release, 16.14.0, came out on [October 14, 2020](https://github.com/facebook/react/releases/tag/v16.14.0). React publishes no end-of-life dates, only a [versioning policy](https://react.dev/community/versioning-policy). The "no longer actively supported" date comes from [endoflife.date](https://endoflife.date/react), which is not run by the React team.
- `npm audit` and the [OSV database](https://osv.dev/list?q=react-dom&ecosystem=npm) list no vulnerabilities for `react` or `react-dom` 16.14.0. The one React 16 advisory, [GHSA-mvjj-gqq2-p4hw](https://github.com/advisories/GHSA-mvjj-gqq2-p4hw), was fixed by [16.4.2](https://react.dev/versions).

## When to look again

- `azure-devops-ui` accepts React 17 or later. Check with `npm view azure-devops-ui peerDependencies`.
- React 16 gets a security advisory.
