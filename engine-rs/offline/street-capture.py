"""One cloud browser session, one instrumented control fed its exact menu RPC stream.
The control has its own slots and rule fingerprint. Never transfer saves between builds.
"""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

source = Path(sys.argv[1])
out = Path('target/street-play/sale')
out.mkdir()
work = Path(tempfile.mkdtemp(prefix='sale-control-'))
crate = work / 'engine-rs'
shadow = work / 'trace'
shadow.mkdir()


def save(name, obj):
    (out / name).write_text(json.dumps(obj, ensure_ascii=False, indent=2) + '\n')


def read_rows(root):
    return [json.loads(s) for s in (root / 'menu.jsonl').read_text().splitlines()]


def inspect(row):
    name = row['file']
    assert Path(name).name == name and name.endswith('.save')
    shutil.copyfile(source / name, out / name)
    result = subprocess.run(['target/release/county', '--inspect-save', '../world', 'target/day0',
                             str(out / name)], capture_output=True)
    if result.returncode:
        return {'file': name, 'exit': result.returncode}
    manifest, game = map(json.loads, result.stdout.splitlines())
    return dict(file=name, exit=0, minute=game['minute'], world=manifest['saveDigest'],
                matches=manifest['saveDigest'] == row['world'], seats=game.get('seats'),
                offers=game.get('offers'), events=[e for e in game.get('events', [])
                if e.get('minute', -1) >= start and e.get('fact') is not None])


def inject(file, anchor, code, before=False):
    path = crate / 'src' / file
    text = path.read_text()
    if text.count(anchor) != 1:
        raise ValueError('ambiguous probe in ' + file + ': ' + anchor)
    text = text.replace(anchor, code + '\n' + anchor if before else anchor + '\n' + code)
    path.write_text(text)


def instrument():
    # Only this disposable cloud copy gains observers. No rules, checks or module lists edited.
    shutil.copytree('src', crate / 'src')
    for name in ('Cargo.toml', 'Cargo.lock'):
        shutil.copyfile(name, crate / name)
    shutil.copytree('benches', crate / 'benches')
    inject('lib.rs', 'pub mod day0;', '''
macro_rules! observe_sale {
    ($at:expr,$kind:literal,$data:expr) => {{
        let minute: i64 = $at;
        if (FIRST..=LAST).contains(&minute) {
            let details=$data;
            eprintln!("STREET {}",serde_json::json!({"t":minute,"kind":$kind,"data":details}));
        }
    }};
}
'''.replace('FIRST', str(start)).replace('LAST', str(end)), True)
    inject('session.rs', 'let result = match method {', '''
        observe_sale!(self.game.minute,"frame",serde_json::json!([method,self.game.seq(),params["body"]["act"]]));
''', True)
    inject('memory.rs', 'for o in self.standing(c,id,c.geo.name(site)){', '''
        observe_sale!(now,"public",serde_json::json!({"id":id,"offer":o.id,"arrived":arrived}));
''')
    inject('trade.rs', 'let word=o.words.iter().find(|w|w.speaker==me);', '''
        observe_sale!(self.minute,"project",serde_json::json!({"id":id,"offer":o.id,"site":site,
            "mine":maker==me,"makerReason":reason,"faceReason":face.err(),"answerable":answerable,
            "ledger":terms.is_some_and(|t|t.2),"lazy":payer.is_some(),"thread":o.thread}));
''', True)
    # A fresh payment cache yields a separate feasibility check. Never label this an attempted purchase.
    inject('trade.rs', 'expires:o.expires,hear:o.hear,busy:reason.is_some(),answerable});', '''
        if let Some(q)=rows.last(){
            if let Some(p)=q.payment.as_ref().filter(|p|p.from_ledger){
                observe_sale!(self.minute,"feasibility",{
                    let probe=QuotePayment{game:p.game,c:p.c,id:p.id,lots:Vec::new(),from_ledger:true,stock:OnceCell::new()};
                    let why=probe.evaluate(q).err();
                    serde_json::json!({"id":id,"offer":q.id,"reason":why,
                        "stock":probe.stock.get().and_then(|s|s.get(&q.goods.want)).map(|s|(s.total,s.available))})
                });
            }
        }
''')
    inject('trade.rs', 'let result=self.payment.as_ref().and_then(|p|p.evaluate(self).err());', '''
        if let Some(p)=&self.payment{
            observe_sale!(p.game.minute,"payment",serde_json::json!({"id":p.id,"offer":self.id,"reason":result,
                "ledger":p.from_ledger,"stock":p.stock.get().and_then(|s|s.get(&self.goods.want)).map(|s|(s.total,s.available))}));
        }
''')
    inject('trade.rs', 'self.remember_exchange(c,&offer,None);', '''
        observe_sale!(now,"publish",serde_json::json!({"id":id,"offer":offer,"op":op,"prior":s.offer}));
''')
    inject('trade.rs', 'self.remember_exchange(c,o,Some(&id));', '''
        observe_sale!(now,"deal",serde_json::json!({"id":id,"offer":o.id,"maker":o.maker}));
''')
    inject('trade.rs', 'for key in &gone{self.remove(people,key,false);}', '''
        for key in &gone{observe_sale!(now,"expired",serde_json::json!({"offer":key}));}
''', True)
    inject('trade.rs', 'self.metrics.away+=1;', '''
        observe_sale!(self.minute,"away",serde_json::json!({"id":id,"offer":key,
            "remaining":self.offers().get(&key).is_some(),"activity":self.actors()[i].activity()}));
''')
    inject('trade.rs', 'qty:s.numbers.get("qty").copied(),want_qty:s.numbers.get("wantQty").copied(),\n        })', '''
        .inspect_err(|why|{
            observe_sale!(self.minute,"rejected",serde_json::json!({"id":id,"op":op,"offer":s.targets.get("offer"),"reason":why}));
        })
''')
    inject('scheduler.rs', 'if self.seats.contains(id){self.remember_replies(c,id);}', '''
        observe_sale!(now,"audible",serde_json::json!({"id":id,"talk":self.talks(id).filter(|o|o.party.as_ref()==Some(id)&&o.hear<=now)
            .map(|o|(&o.id,&o.maker,o.hear,&o.thread)).collect::<Vec<_>>()}));
''')
    inject('game/observation/chronicle.rs', 'for (speaker,place,event) in replies{', '''
        observe_sale!(self.minute,"heard",serde_json::json!({"id":id,"speaker":speaker,"event":event}));
''')
    inject('scheduler.rs', 'stop|=peer_stop;', '''
        observe_sale!(at,"watch",serde_json::json!({"id":id,"start":start,"end":end,"alarm":alarm,
            "idle":self.actors()[id].activity().is_none(),"reshape":previous.is_some(),"peer":peer_stop,"stop":stop,
            "incoming":self.talks(id).filter(|o|o.party.as_deref()==Some(id)&&o.hear>start&&o.hear<=at)
            .map(|o|(&o.id,&o.maker,o.hear,&o.thread)).collect::<Vec<_>>()}));
''')
    inject('scheduler.rs', 'if stop{\n                        self.stopped=true;', '''
        observe_sale!(at,"stopped",serde_json::json!({"id":id,"start":start,"end":end}));
''')
    inject('mind.rs', 'let mut belief=game.projected(c,id)?;', '''
        observe_sale!(game.minute,"decision",serde_json::json!({"id":id,"site":belief.view.site,"refused":refused,
            "offers":belief.view.offers.iter().map(|o|o.id).collect::<Vec<_>>()}));
''')
    inject('mind.rs', 'let local_rows=belief.view.offers.len();', '''
        observe_sale!(game.minute,"plan",serde_json::json!({"id":id,"site":belief.view.site,
            "selected":match &plan{
                Plan::Start(a,d)=>serde_json::json!({"do":a,"duration":d}),
                Plan::Negotiate(op,s)=>serde_json::json!({"op":op,"targets":s.targets,"numbers":s.numbers}),
                Plan::Idle(d)=>serde_json::json!({"idle":d})
            }}));
''', True)
    inject('mind/exchange.rs', 'let (_,batch,wallet)=payment.unwrap();', '''
        observe_sale!(v.minute,"candidate",serde_json::json!({"id":v.id,"offer":o.id,
            "heard":heard,"wallet":wallet,"batch":batch.map(|(_,l)|l.qty),"paused":o.paused,"busy":o.busy}));
''')
    inject('mind/exchange.rs', 'let terms=&budgets[budget].1;', '''
        observe_sale!(v.minute,"terms",serde_json::json!({"id":v.id,"offer":o.id,
            "terms":terms.iter().map(|t|(t.qty,t.purse,t.count,t.severity,t.reference)).collect::<Vec<_>>()}));
''')
    inject('mind/exchange.rs', 'if o.reply!=heard||!self.can_reply(o){continue;}', '''
        observe_sale!(v.minute,"bargain",serde_json::json!({"id":v.id,"offer":o.id,"qty":g,
            "asked":x,"willingNumerator":t.willing(g,t.severity)*g,"denominator":t.qty,"reply":o.reply,
            "heard":heard,"canReply":self.can_reply(o),"answerable":o.answerable}));
''', True)
    inject('mind/exchange.rs', 'let price=last.map_or(offer,|p|offer.max(p));', '''
        observe_sale!(v.minute,"bid",serde_json::json!({"id":v.id,"offer":o.id,"price":price,
            "limit":limit,"last":last,"otherPending":answer.is_some()}));
''')
    inject('game.rs', 'self.actors[i].activity=Some(Activity{started:self.minute,due:end,action,extra,precise,audience,obligation:None});', '''
        observe_sale!(self.minute,"begin",serde_json::json!({"id":id,"activity":self.actors[i].activity(),"leaving":leaving}));
''')


def control():
    instrument()
    log = work / 'build'
    with log.open('wb') as stream:
        build = subprocess.run(['cargo', 'build', '--release', '--locked', '--bin', 'county',
                                '--target-dir', str(crate / 'target')], cwd=crate,
                               stdout=stream, stderr=subprocess.STDOUT)
    if build.returncode:
        print('Street control compile failed', flush=True)
        for line in log.read_text().splitlines():
            if line.startswith('error[') or line.strip().startswith('--> src/'):
                print(line[:140])
        return
    with (work / 'events').open('wb') as stream:
        process = subprocess.Popen([str(crate / 'target/release/county'), '../world', 'target/day0',
                                    str(work / 'slots')], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                   stderr=stream, env=dict(os.environ, COUNTY_STREET_CAPTURE=str(shadow)))
        for i, row in enumerate([dict(method='createSession', params={}), *main]):
            frame = dict(jsonrpc='2.0', id=i, method=row['method'], params=row['params'])
            process.stdin.write(json.dumps(frame, ensure_ascii=False).encode() + b'\n')
            process.stdin.flush()
            reply = json.loads(process.stdout.readline())
            if reply.get('id') != i or 'error' in reply:
                print('Street control RPC failed at', i, flush=True)
                break
        process.stdin.close()
        process.wait()
    rows = read_rows(shadow)
    changes = []
    for i, (left, right) in enumerate(zip(main, rows)):
        keys = [k for k in set(left) | set(right) if k != 'rules' and left.get(k) != right.get(k)]
        if keys:
            changes.append([i, sorted(keys)])
    save('comparison.json', dict(primary=len(main), control=len(rows), differences=changes,
        equal=len(main)==len(rows) and not changes and all(r.get('sameBytes') for r in checkpoints),
        controlCheckpoints=[{k:v for k,v in row.items() if k not in ('params','snapshot')}
                            for row in rows if row.get('file') or row.get('captureError')]))
    with (work / 'events').open() as stream, (out / 'people.jsonl').open('w') as dest:
        for line in stream:
            if line.startswith('STREET '):
                entry = json.loads(line[7:])
                dest.write(json.dumps(entry, ensure_ascii=False) + '\n')


main = read_rows(source)
checkpoints = [r for r in main if 'file' in r]
save('browser.json', main)
start, end = checkpoints[0]['minute'], checkpoints[-1]['minute']
verified = []
for checkpoint in checkpoints:
    verified.append(inspect(checkpoint))
    save('inspected.json', verified)
control()
