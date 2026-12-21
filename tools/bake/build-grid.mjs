// 本地由 Cargo 检查构建是否过期。CI 使用同一提交产出的宿主。
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
if (args.length && (args.length !== 1 || args[0] !== '--check')) throw new Error('用法 node tools/bake/build-grid.mjs [--check]');
const cwd = fileURLToPath(new URL('../../engine-rs/', import.meta.url));
const [cmd, ...prefix] = process.env.GITHUB_ACTIONS === 'true'
  ? ['target/release/county']
  : ['cargo', 'run', '--release', '--locked', '--'];
const result = spawnSync(cmd, [...prefix, '--grid', '../world', args[0] ?? '--write'], { cwd, stdio: 'inherit' });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
