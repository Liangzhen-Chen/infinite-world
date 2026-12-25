import sys
p=sys.argv[1];s=open(p,encoding='utf8').read()
a='let mut shell=ShellReturnGuard::take(self,c,&county,false);'
assert s.count(a)==1 and s.count('                drop(shell);\n')==1
open(p,'w',encoding='utf8').write(s.replace(a,'let _=&county;let shell=&mut *self;').replace('                drop(shell);\n','').replace('{ExecComponent,ShellReturnGuard}','ExecComponent'))
