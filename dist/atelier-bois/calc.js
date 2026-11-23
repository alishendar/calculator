"use strict";

globalThis.Wood = (() => {
  function section(b, h) {
    return { area: b*h, inertia: b*h**3/12, modulus: b*h**2/6, weak: h*b**3/12 };
  }

  // SI beam kernel: kN, m, kN·m². Loads and downward deflections are positive.
  function elastic(L, a, line, point, EI) {
    const left = line*L/2 + point*(L-a)/L;
    const right = line*L/2 + point*a/L;
    const moment = x => left*x - line*x*x/2 - point*Math.max(0, x-a);
    const shear = x => left-line*x-(x>=a ? point : 0);
    function shape(x) {
      const u = x<=a ? x : L-x;
      const q = x<=a ? L-a : a;
      return {u, q, sign: x<=a ? 1 : -1};
    }
    function displacement(x) {
      const {u,q} = shape(x);
      return (line*x*(L-x)*(L*L+x*(L-x))/24 + point*q*u*(L*L-q*q-u*u)/(6*L))/EI;
    }
    function slope(x) {
      const {u,q,sign} = shape(x);
      return (line*(L-2*x)*(L*L+2*x*(L-x))/24 + sign*point*q*(L*L-q*q-3*u*u)/(6*L))/EI;
    }
    const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
    const candidates = [0,a,L];
    if (line>0) candidates.push(clamp(left/line,0,a),clamp((left-point)/line,a,L));
    let lo = 0, hi = L;
    for (let i=0; i<55; i++) {
      const mid = (lo+hi)/2;
      if (slope(mid)>0) lo=mid;
      else hi=mid;
    }
    const xDeflection = (lo+hi)/2;
    return {left,right,moment,shear,displacement,xDeflection,maxDeflection:displacement(xDeflection),maxMoment:Math.max(...candidates.map(moment)),maxShear:Math.max(left,right)};
  }

  function beam(v) {
    const s = section(v.b,v.h);
    const weight = v.weight === "yes" ? s.area*1e-6*v.density : 0;
    const G = v.g+weight, Q = v.q;
    const EI = v.E*s.inertia*1e-9;
    const run = (line,point) => elastic(v.L,v.a,line,point,EI);
    const u = run(v.gammaG*G+v.gammaQ*Q,v.gammaQ*v.P);
    const instant = run(G+Q,v.P);
    const factorQ = 1+v.psi*v.creep;
    const final = run(G*(1+v.creep)+Q*factorQ,v.P*factorQ);
    const stressM = u.maxMoment*1e6/s.modulus;
    const stressV = 1.5*u.maxShear*1e3/(s.area*v.shearFactor);
    const stressA = u.left*1e3/(v.b*v.bearingA);
    const stressB = u.right*1e3/(v.b*v.bearingB);
    return {s,weight,u,instant,final,stressM,stressV,stressA,stressB,
      instantLimit:v.L*1000/v.limitI,finalLimit:v.L*1000/v.limitF};
  }

  function joint(v) {
    const n = v.rows*v.cols;
    const side = (v.width-(v.rows-1)*v.a2)/2;
    const far = v.length-v.end-(v.cols-1)*v.a1;
    const shear = v.V/n, tension = v.N/n;
    const ratioV = shear===0 ? 0 : shear/(v.eff*v.Rv);
    const ratioN = tension===0 ? 0 : tension/(v.eff*v.Rn);
    const interaction = !v.V || !v.N ? Math.max(ratioV,ratioN) :
      v.rule==="linear" ? ratioV+ratioN :
      v.rule==="quadratic" ? ratioV**2+ratioN**2 : null;
    return {n,side,far,shear,tension,ratioV,ratioN,interaction,
      geometry:[
        ...(v.cols>1 ? [["Entraxe parallèle au fil",v.a1,v.minA1]] : []),
        ...(v.rows>1 ? [["Entraxe perpendiculaire au fil",v.a2,v.minA2]] : []),
        ["Distance au bout gauche",v.end,v.minEnd],
        ["Distance au bout droit",far,v.minEnd],
        ["Distance aux rives latérales",side,v.minSide]
      ]};
  }
  return {section,elastic,beam,joint};
})();
