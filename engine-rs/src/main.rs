#![forbid(unsafe_code)]
use county::{day0::Day0, session::Session};
use serde::Deserialize;
use serde_json::{json, Value};
use std::{io::{self, BufRead, Write}, path::PathBuf};

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Request {
    jsonrpc: String,
    id: u64,
    method: String,
    params: Value,
}

fn error(id: Value, code: i32, message: &str) -> Value {
    json!({"jsonrpc":"2.0","id":id,"error":{"code":code,"message":message}})
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let args=std::env::args_os().skip(1).map(PathBuf::from).collect::<Vec<_>>();
    if let [flag,world,snapshot,save]=&args[..]{
        if flag.as_os_str()=="--inspect-save"{
            let session=Session::open(Day0::load(world,snapshot)?,PathBuf::new())?;
            return session.inspect(save,io::BufWriter::new(io::stdout().lock()));
        }
    }
    let [world, snapshot, saves]: [PathBuf; 3] = args.try_into()
        .map_err(|_| "usage: county WORLD DAY0 SAVE_ROOT | county --inspect-save WORLD DAY0 SAVE | county --day0 WORLD DAY0 | county --grid WORLD --check|--write")?;
    if world.as_os_str()=="--day0"{return Day0::build(&snapshot,&saves);}
    if world.as_os_str()=="--grid"{
        return Day0::grid(&snapshot,&saves);
    }
    let mut live:Option<Session> = None;
    let mut out = io::stdout().lock();
    for line in io::stdin().lock().lines() {
        let line = line?;
        let frame = match serde_json::from_str::<Request>(&line) {
            Err(e) if e.is_syntax() || e.is_eof() => error(Value::Null, -32700, "Parse error"),
            Err(_) => error(Value::Null, -32600, "Invalid Request"),
            Ok(req) if req.jsonrpc != "2.0" => error(req.id.into(), -32600, "Invalid Request"),
            Ok(req) => {
                let response = std::panic::catch_unwind(std::panic::AssertUnwindSafe(||match (req.method.as_str(), live.as_mut()) {
                    ("createSession", None) => {
                        match Day0::load(&world, &snapshot).and_then(|d| Session::open(d, saves.join("county"))) {
                            Ok(mut session) => {
                                session.configure(&req.params)?;
                                let contract = session.contract();
                                live = Some(session);
                                Ok(contract)
                            }
                            Err(e) => {
                                eprintln!("Day-0: {e}");
                                Err((-32000, "开局加载失败。请检查世界数据，在仓库根目录执行 npm run day0 后重新启动"))
                            }
                        }
                    }
                    ("createSession", _) => Err((-32602, "Invalid session creation")),
                    (_, None) => Err((-32001, "Session not created")),
                    (method, Some(session)) => session.dispatch(method, req.params),
                })).unwrap_or_else(|_|{live=None;Err((-32603,"Session request failed"))});
                match response {
                    Ok(result) => json!({"jsonrpc":"2.0","id":req.id,"result":result}),
                    Err((code, message)) => error(req.id.into(), code, message),
                }
            }
        };
        serde_json::to_writer(&mut out, &frame)?;
        out.write_all(b"\n")?;
        out.flush()?;
    }
    Ok(())
}
