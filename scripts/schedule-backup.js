// macOS: runs the backup every day at 12:00. If the Mac is asleep then, it runs on waking.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const project = fileURLToPath(new URL('..', import.meta.url));
if (!existsSync(join(project, '.env.backup'))) throw new Error('Create .env.backup first (see README).');
const label = 'org.otherpeoplestuesdays.backup';
const agents = join(homedir(), 'Library/LaunchAgents');
const plist = join(agents, `${label}.plist`);
const log = join(homedir(), 'Library/Logs/tuesday-backup.log');
const xml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const args = [process.execPath, `--env-file=${join(project, '.env.backup')}`, join(project, 'scripts/backup.js')];

mkdirSync(agents, { recursive: true });
writeFileSync(plist, `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>${label}</string>
  <key>ProgramArguments</key><array>${args.map((a) => `<string>${xml(a)}</string>`).join('')}</array>
  <key>StartCalendarInterval</key><dict><key>Hour</key><integer>12</integer><key>Minute</key><integer>0</integer></dict>
  <key>StandardOutPath</key><string>${xml(log)}</string>
  <key>StandardErrorPath</key><string>${xml(log)}</string>
</dict></plist>
`);
const domain = `gui/${process.getuid()}`;
try { execFileSync('launchctl', ['bootout', domain, plist], { stdio: 'ignore' }); } catch { /* not loaded yet */ }
execFileSync('launchctl', ['bootstrap', domain, plist]);
console.log(`Scheduled daily at 12:00. Log: ${log}\nTo stop: launchctl bootout ${domain} "${plist}" && rm "${plist}"`);
