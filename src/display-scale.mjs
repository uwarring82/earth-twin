// Illustrative display scales in relative brightness units; not human vision.
export const referenceWhite=1;
export const logStrength=100;
export function displayScale(value,scale='linear') {
  const x=Math.max(0,value)/referenceWhite;
  return Math.min(1,scale==='logarithmic' ? Math.log1p(logStrength*x)/Math.log1p(logStrength) : x);
}
const glsl=value=>Number(value).toFixed(1);
export const displayScaleGLSL=`
  const float referenceWhite = ${glsl(referenceWhite)};
  const float logStrength = ${glsl(logStrength)};
  vec3 displayScale(vec3 signal, bool logarithmic) {
    vec3 x=max(signal,vec3(0.0))/referenceWhite;
    vec3 mapped=logarithmic ? log(vec3(1.0)+logStrength*x)/log(1.0+logStrength) : x;
    return clamp(mapped,0.0,1.0);
  }
`;
