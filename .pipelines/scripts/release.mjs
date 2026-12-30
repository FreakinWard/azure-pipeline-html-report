// release.mjs stamp <version>   Writes the version into the files that are packaged. Never committed.
// release.mjs prod              Publishes $PROD_VSIX with semantic-release, which then tags the commit.
//                               Writes the release notes to $RELEASE_NOTES.
import { readFileSync, writeFileSync } from 'node:fs';
import semanticRelease from 'semantic-release';

function stamp(version) {
  const edit = (file, change) => {
    const json = JSON.parse(readFileSync(file, 'utf8'));
    change(json);
    writeFileSync(file, `${JSON.stringify(json, null, 2)}\n`);
  };
  const [Major, Minor, Patch] = version.split('.');
  edit('azure-devops-extension.json', m => { m.version = version; });
  edit('PublishHtmlReport/task.json', t => { t.version = { Major, Minor, Patch }; });
}

async function prod() {
  const result = await semanticRelease({ repositoryUrl: process.env.BUILD_REPOSITORY_URI });
  if (!result) throw new Error('Nothing was released. If main has newer commits, approve the newest run instead.');
  writeFileSync(process.env.RELEASE_NOTES, result.nextRelease.notes);
}

const commands = { stamp, prod };
const [command, ...args] = process.argv.slice(2);
if (!commands[command]) throw new Error(`Use one of: ${Object.keys(commands).join(', ')}`);
await commands[command](...args);
