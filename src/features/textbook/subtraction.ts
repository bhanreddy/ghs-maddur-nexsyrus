export type Blocks = { tens: number; ones: number; removedTens: number; removedOnes: number };
export type Move = 'exchange' | 'ten' | 'one';

export function validPair(a: number, b: number) {
  return Number.isInteger(a) && Number.isInteger(b) && a <= 99 && b >= 10 && a >= b;
}
export function blocks(a: number): Blocks {
  return { tens: Math.floor(a/10), ones: a%10, removedTens: 0, removedOnes: 0 };
}
export function moves(state: Blocks, b: number) {
  const ones = b%10 - state.removedOnes;
  const tens = Math.floor(b/10) - state.removedTens;
  return {
    exchange: state.ones < ones && state.tens > 0,
    one: ones > 0 && state.ones >= ones,
    ten: tens > 0 && state.tens > 0,
    done: tens === 0 && ones === 0,
  };
}
export function move(state: Blocks, b: number, action: Move): Blocks {
  if (!moves(state,b)[action]) return state;
  if (action === 'exchange') return {...state,tens:state.tens-1,ones:state.ones+10};
  if (action === 'ten') return {...state,tens:state.tens-1,removedTens:state.removedTens+1};
  return {...state,ones:state.ones-1,removedOnes:state.removedOnes+1};
}
