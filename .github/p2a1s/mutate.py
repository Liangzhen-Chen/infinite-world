import sys
G,I,S='src/game.rs','src/index.rs','src/shard/shell.rs'
V='cross_shard_move_is_visible_inside_the_same_shell'
M={
 # 人跨片不搬家
 'housing':(G,'        self.actors.move_actor_shard(i,self.actors.shard_of(i),self.shard_of(i));\n','',V),
 # 归还时不登记新行号
 'overlay':(I,'if local_shard_moves.is_empty(){return;}\n','return;\n',V),
 # 换行的人没有改登记
 'row':(I,'if let Some(other)=shifted{seats[other.0]=left;}','let _=shifted;',V),
 # 守卫不归还
 'return':(S,'if let Some(shell)=self.shell.take(){return_component_shells','if let Some(shell)=self.shell.take().filter(|_|!std::thread::panicking()){return_component_shells','panic_unwind_restores_all_taken_shards_and_actors'),
 # 事件按归还先后并入
 'order':(S,'    logs.sort_by_key(|row|row.0);\n','','disjoint_components_run_mut_game_in_thread_scope_zero_unsafe'),
 # 不看当前簇
 'strict':(I,'if !self.strict_isolation||self.active(a)','if true||self.active(a)','strict_isolation_rejects_out_of_shell_person_and_shard'),
 # 缺目录仍照常结算
 'partial':(G,'if self.partial{Err(CROSS_CLUSTER_VIOLATION)}else{Ok(())}','Ok(())','strict_isolation_rejects_out_of_shell_person_and_shard'),
}
p,a,b,t=M[sys.argv[1]]
s=open(p,encoding='utf8').read();assert s.count(a)==1,(p,s.count(a));open(p,'w',encoding='utf8').write(s.replace(a,b));print(t)
