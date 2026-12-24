# 只为归因：在本卡上把 Population.recent 原样加回，并去掉 Sync 断言。
p='src/index.rs';s=open(p,encoding='utf8').read()
def sub(a,b):
    global s
    assert s.count(a)==1,a
    s=s.replace(a,b)
sub('    lookup:HashMap<String,Person>,\n','    lookup:HashMap<String,Person>,\n    recent:std::cell::Cell<Option<Person>>,\n')
sub('{self.lookup.get(name).copied()}','''{
        if let Some(i)=self.recent.get(){
            if self.names[i.0]==name{return Some(i);}
        }
        let i=*self.lookup.get(name)?;
        self.recent.set(Some(i));
        Some(i)
    }''')
sub('rows,lookup,misplaced','rows,lookup,recent:Default::default(),misplaced')
sub('const _:fn()=||{fn assert_sync<T:Sync>(){} assert_sync::<Population>();};\n','')
open(p,'w',encoding='utf8').write(s)
