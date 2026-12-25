import sys
P,I,L,S='src/game/persist.rs','src/index.rs','src/ledger.rs','src/save/mod.rs'
T='game::persist::sigma_tests::'
R=T+'sigma_blocks_roundtrip_and_a29_sweep_bitwise_identical';F=T+'state_written_into_a_foreign_shard_is_refused'
O='session::save_v2::oversize_and_foreign_packages_are_refused'
M={
 # 照片内行序写人
 'order':(I,'        rows.sort_unstable_by_key(|r|r.0);\n        rows\n','        rows\n',R),
 # 空账户写在空行停着的片
 'vacant':(L,'at=self.base(owner).0 as usize;','let _=&mut at;',T+'an_empty_account_is_saved_where_its_holder_stands'),
 # 不核归片
 'local':(P,'if !part.local(&c.shard_map,s){return None;}','',F),
 # 两片各有一份时取后一份
 'join':(P,'if all.insert(key,row).is_some(){return None;}','all.insert(key,row);',F),
 # 灶火全堆首片
 'hearth':(P,'homes.get(house).copied().unwrap_or(ShardId(0))','{let _:Option<&ShardId>=homes.get(house);ShardId(0)}',F),
 # 过期记忆照写
 'sweep':(P,'a.forget_lapsed(p,now);','let _=(p,now);',R),
 # 不拒孤儿块
 'orphan':(P,'blocks.len()!=2+RESERVED.len()+c.shard_map.len()||','',F),
 # 预留块可以有内容
 'reserved':(P,'is_none_or(|b|!b.is_empty())','is_none()',F),
 # 编码换了却不换号
 'canonical':(S,'const CANONICAL:u32=2;','const CANONICAL:u32=1;','session::save_v2::writings_block_registered_and_merkle_covers_all_sigma_blocks'),
}
p,a,b,t=M[sys.argv[1]]
s=open(p,encoding='utf8').read();assert s.count(a)==1,(p,s.count(a));open(p,'w',encoding='utf8').write(s.replace(a,b));print(t)
