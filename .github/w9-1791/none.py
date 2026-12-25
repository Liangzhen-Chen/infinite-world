# 只在取证副本里用：已采满并回到交割地的雇工，这一步没有履约动作时，记下身体、货批和雇主状况。
p='src/mind.rs';s=open(p,encoding='utf8').read()
a='            let step=game.agreement_step(c,id,&belief);\n            belief.check()?;\n';assert s.count(a)==1
s=s.replace(a,a+'''            #[cfg(test)]
            if step.is_none(){
                if let Some(r)=belief.agreements.iter().find(|r|r.counterparty.as_deref()==Some(id.name())&&r.status=="active"&&r.remaining==0){
                    println!("NONE {} {}",r.id,game.none_1791(c,&id,&belief,r));
                }
            }
''')
open(p,'w',encoding='utf8',newline='\n').write(s)
p='src/mind/agreements.rs';s=open(p,encoding='utf8').read()
a='#[cfg(test)]\nmod engine_hardening_013a;';assert s.count(a)==1
s=s.replace(a,'''#[cfg(test)]
impl Game{
    pub(crate) fn none_1791(&self,c:&County,id:&str,b:&Belief<'_>,r:&crate::game::Agreement)->serde_json::Value{
        let due=r.deadline_minute.unwrap();
        let v=&b.view;
        let lots:Vec<_>=v.lots.iter().filter(|(_,l)|l.place.is_none()&&l.resource==r.deliver.resource)
            .map(|(k,l)|serde_json::json!([k,l.qty.to_string(),b.sale_lot(k,l),format!("{:?}",self.delivery_lot(c,id,k,r))])).collect();
        let needs:Vec<_>=v.body.needs.iter().filter(|n|n.lethal.is_some()).map(|n|serde_json::json!([n.id,n.severity,n.awake,n.marks,n.lethal])).collect();
        serde_json::json!({"at":v.minute,"site":v.site,"place":r.place,"due":due,"need":r.transfer_qty(),"lots":lots,"needs":needs,
            "retry":b.revisit_at(due)-v.minute,"one":b.affords(1),"ok":b.affords(b.revisit_at(due)-v.minute),
            "ready":format!("{:?}",self.delivery_ready(c,id,r)),"maker":self.can_receive_share(c,&r.issuer,&r.deliver.resource,r.transfer_qty())})
    }
}

'''+a)
open(p,'w',encoding='utf8',newline='\n').write(s)
