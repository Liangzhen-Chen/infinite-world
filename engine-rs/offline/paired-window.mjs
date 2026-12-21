// 此次云端取证：从只读公开仓库拉固定的主线树，独立临时目录复用本次安装的相同依赖。
import {spawn,execFileSync} from 'node:child_process';
import {mkdtempSync,copyFileSync,symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {once} from 'node:events';
import assert from 'node:assert/strict';

export function baseline(day){
  const sha='8f89f45872546512ef85899228f3a83c3e0801b1';
  const cwd=mkdtempSync(join(tmpdir(),'baseline-window-'));
  const git=(...args)=>execFileSync('git',args,{cwd,encoding:'utf8'});
  git('init','-q');
  git('fetch','-q','--no-tags','--depth=1','https://github.com/Liangzhen-Chen/infinite-world.git',sha);
  git('checkout','-q','--detach',sha);
  assert.equal(git('rev-parse','HEAD').trim(),sha);
  symlinkSync(resolve('../node_modules'),join(cwd,'node_modules'),'dir');
  const file='offline/market-window.mjs';
  copyFileSync(file,join(cwd,'engine-rs',file));
  const child=spawn(process.execPath,[file,'--opening-window',String(day),sha],{cwd:join(cwd,'engine-rs'),stdio:'inherit'});
  return once(child,'close');
}
