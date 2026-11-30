// Convert right-face resultants to the section diagram convention.
// Keep the right-hand vectors for stress recovery and global projections.
export function sectionEffort(key, value) {
 return ['Vy', 'Vz', 'My'].includes(key) && value !== 0 ? -value : value;
}

export function ordinateDirection(key) {
 return ['Vy', 'Vz', 'My', 'Mz'].includes(key) ? 1 : -1;
}

export function localEffortDirection(axes, key) {
 const transverse = axes[key === 'Vy' || key === 'Mz' ? 1 : 2];
 return transverse.map(value => -ordinateDirection(key) * value);
}

export const effortDiagramLegend = 'N positif en traction. V et M positifs sous l’axe dans le plan local de l’effort.';
