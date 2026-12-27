// Estate additions are versioned separately from the frozen owner requirement seed.
export const estateFamilies = Object.freeze([
  Object.freeze({id:'EXT_FACILITY_POOL-01',zone:'EXT_FACILITY_POOL',priority:'P0',
    label:'communal pool steps',required:Object.freeze(['enter','exit']),entityId:'facility.pool.steps',kind:'pool'}),
  Object.freeze({id:'EXT_FACILITY_POOL-02',zone:'EXT_FACILITY_POOL',priority:'P0',
    label:'communal pool water',required:Object.freeze(['swim','dive','surface']),entityId:'facility.pool.swim',kind:'pool'}),
]);
export const estateByFamily = new Map(estateFamilies.map(f=>[f.id,f]));
