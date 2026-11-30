"use strict";

globalThis.TimberCatalog = (() => {
  const solid = "Bois massif · EN 338:2016";
  const glulam = "Lamellé-collé · EN 14080:2013";
  const data = {
    C16: [solid,9000,16,3.2,2.2,370],
    C24: [solid,11000,24,4,2.5,420],
    C30: [solid,12000,30,4,2.7,460],
    GL24h: [glulam,11500,24,3.5,2.5,420],
    GL28h: [glulam,12600,28,3.5,2.5,460],
    GL32h: [glulam,14200,32,3.5,2.5,490]
  };
  const source = "https://www.swedishwood.com/siteassets/5-publikationer/pdfer/sw-design-of-timber-structures-vol2-2022.pdf";
  const options = Object.entries(data).map(([key,[family]])=>[key,key+" · "+family.split(" · ")[0]]);
  function design(key,kmod,gammaM) {
    const [family,E,fmk,fvk,fck,rho]=data[key];
    const factor=kmod/gammaM;
    return {family,E,fmk,fvk,fck,rho,fm:fmk*factor,fv:fvk*factor,fc:fck*factor,density:rho*0.00981};
  }
  function factors(key, serviceClass, duration) {
    const modification = serviceClass===3 ? [0.5,0.55,0.65,0.7,0.9] : [0.6,0.7,0.8,0.9,1.1];
    return {kmod:modification[duration],gammaM:data[key][0]===glulam?1.25:1.3,creep:[0.6,0.8,2][serviceClass-1]};
  }
  return {options,design,source,factors};
})();
