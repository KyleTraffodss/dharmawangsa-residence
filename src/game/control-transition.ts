/** Vehicle entry/exit preserves only WASD keys known to be physically held.
 * Blur/pause still discard every input. A browser repeat is never needed to
 * recreate a movement key that remained down through a successful transition. */
export function retainVehicleMovement(keys:Set<string>,keyboard:Map<string,string>):void{
  const retained=new Set<string>();
  for(const [physical,action] of keyboard){
    if(/^Key[WASD]$/.test(action)&&keys.has(action))retained.add(action);
    else keyboard.delete(physical);
  }
  keys.clear();for(const action of retained)keys.add(action);
}
