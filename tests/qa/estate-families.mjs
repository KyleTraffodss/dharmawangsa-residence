// Estate additions are versioned separately from the frozen owner requirement seed.
export const estateFamilies = Object.freeze([
  Object.freeze({id:'EXT_FACILITY_POOL-01',zone:'EXT_FACILITY_POOL',priority:'P0',
    label:'communal pool steps',required:Object.freeze(['enter','exit']),entityId:'facility.pool.steps',kind:'pool'}),
  Object.freeze({id:'EXT_FACILITY_POOL-02',zone:'EXT_FACILITY_POOL',priority:'P0',
    label:'communal pool water',required:Object.freeze(['swim','dive','surface']),entityId:'facility.pool.swim',kind:'pool'}),
]);
export const estateByFamily = new Map(estateFamilies.map(f=>[f.id,f]));

// Unlike the one-entity pool families, each native driveway gate is a
// two-leaf assembly. Keep these exact registered IDs separate so the frozen
// single-entity catalog and its coverage semantics remain unchanged.
export const estateGateFamilies = Object.freeze(['01','02','03','04','05','06'].map(lot=>{
  const id='villa.'+lot+'.gate.drive';
  return Object.freeze({id,zone:'EXT_ESTATE_PLOT_'+lot,kind:'slider',effect:'villa-drive-gate',
    initial:1,required:Object.freeze(['open','close']),
    entityIds:Object.freeze([id+'-a',id+'-b'])});
}));
export const estateGateByFamily = new Map(estateGateFamilies.map(f=>[f.id,f]));