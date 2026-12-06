export function spacing(size: number): string {
  return `#v(${size}em * (if classic { 0.5 } else { 1 }))`;
}
