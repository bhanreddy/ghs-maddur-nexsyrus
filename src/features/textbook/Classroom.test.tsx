import React from 'react';
import { Text, TextInput } from 'react-native';
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import jsQR from 'jsqr';
import { Blackboard } from './Blackboard';
import type { PublishedPage, SubtractionModel } from './client';
import { PageScanner } from './PageScanner';
import { blocks, move, moves, validPair } from './subtraction';
import { readCard } from './pilot';
import { cardMatrix, cards, pageMatrix, readPageQR, worksheet } from './worksheet';

let mockGranted = true;
jest.mock('expo-camera', () => ({
  CameraView:'TestCamera', useCameraPermissions:()=>[{granted:mockGranted}, async()=>({granted:false})],
}));

test('all 4,095 valid two-digit pairs conserve the starting value at every step and terminate with the correct answer', () => {
  let pairs=0;
  for (let a=10;a<=99;a++) for (let b=10;b<=a;b++) {
    let current = blocks(a);
    if (!validPair(a,b)) throw Error('valid pair rejected');
    for(let i=0;!moves(current,b).done;i++) {
      const allowed = moves(current,b);
      const next = move(current,b,allowed.exchange?'exchange':allowed.one?'one':'ten');
      if (next===current || i>18 || next.tens<0 || next.ones<0 ||
          10*(next.tens+next.removedTens)+next.ones+next.removedOnes!==a) throw Error(`Invalid move ${a}-${b}`);
      current = next;
    }
    if (10*current.tens+current.ones!==a-b) throw Error(`Wrong answer ${a}-${b}`);
    pairs++;
  }
  expect(pairs).toBe(4095);
  for (const [a,b] of [[100,10],[52,9],[10,11],[11.5,10]]) expect(validPair(a,b)).toBe(false);
  const initial=blocks(52);
  expect(move(initial,21,'exchange')).toBe(initial);
  expect(move(initial,28,'one')).toBe(initial);
  expect(move(initial,28,'exchange')).toMatchObject({tens:4,ones:12});
});

function decode({size,data}:ReturnType<typeof pageMatrix>) {
  const width=(size+8)*5;
  const image=new Uint8ClampedArray(width*width*4).fill(255);
  data.forEach((black,i)=>{
    if (!black) return;
    const x=(i%size+4)*5, y=(Math.floor(i/size)+4)*5;
    for(let r=0;r<5;r++) for(let c=0;c<5;c++){
      const start=((y+r)*width+x+c)*4;
      image.fill(0,start,start+3);
    }
  });
  return jsQR(image,width,width)!.data;
}
test.each(['NX3M42','NX3M43'])('printed %s QR round-trips through a separate decoder',code=>{
  const decoded=decode(pageMatrix(code));
  expect(decoded).toBe('NEXMAXX:PAGE:1:'+code);
  expect(readPageQR(decoded)).toBe(code);
  expect(readCard(decoded)).toBe('rejected');
});
test('all four printable cards decode to a choice only, separate from textbook links',()=>{
  for (const choice of ['A','B','C','D'] as const) {
    const code=decode(cardMatrix(choice));
    expect(code).toBe('NEXMAXX:VOTE:1:'+choice);
    expect(readCard(code)).toBe(choice);
    expect(readPageQR(code)).toBeNull();
    expect(readCard(code+'?name=pupil')).toBe('rejected');
  }
  expect(cards().match(/<svg/g)).toHaveLength(4);
  expect(cards()).not.toMatch(/https:|script|enrollment/i);
});

const model: SubtractionModel={version:1,type:'subtract-tens-ones',minuend:52,subtrahend:28};
test('worksheets contain only questions, the page reference and escaped text',()=>{
  const page={page:{code:'NX3M42',displayNumber:'42'},book:{title:'3 & Maths'},lesson:{title:'<script>bad</script>'},
    activities:[{title:'Exchange a ten',instructions:'Secret answer',interactive:model}]} as PublishedPage;
  const html=worksheet([page],[52,21]);
  expect(html).toContain('52 − 21 = ______');
  expect(html).toContain('NX3M42');
  expect(html).toContain('&lt;script&gt;');
  expect(html).not.toMatch(/<script>|Secret answer|= 31|= 24|https:/);
  for (const input of ['NX3M42','NEXMAXX:PAGE:2:NX3M42','https://example.org/q','NEXMAXX:PAGE:1:NX3M42?student=1']) {
    expect(readPageQR(input)).toBeNull();
  }
  expect(()=>pageMatrix('NX3M42"')).toThrow();
});

let root: ReactTestRenderer;
const labels = () => root.root.findAllByType(Text).map(el => React.Children.toArray(el.props.children).join(''));
const press=async(label:string)=>{
  const button=root.root.findAll(el=>typeof el.props.onPress==='function' &&
    el.findAllByType(Text).some(t=>t.props.children===label))[0];
  expect(button).toBeDefined();
  expect(button.props.disabled).toBeFalsy();
  await act(async()=>{ await button.props.onPress(); });
};
afterEach(async()=>{ await act(async()=>{root?.unmount();}); });

test('board exchange, undo, reset, reveal, edit, validation and print are independent of delivery', async()=>{
  const print=jest.fn();
  await act(async()=>{ root=create(<Blackboard title="Lesson" model={model} print={print} close={jest.fn()}/>); });
  expect(labels()).toContain('?');
  await press('Exchange a ten');
  expect(labels()).toEqual(expect.arrayContaining(['4 tens','12 ones']));
  await press('Take 1 one');
  expect(labels()).toContain('11 ones');
  await press('Undo');
  expect(labels()).toContain('12 ones');
  await press('Reveal answer');
  expect(labels()).toContain('24');
  await press('Hide answer');
  expect(labels()).not.toContain('24');
  await press('Reset');
  expect(labels()).toContain('5 tens');
  const edit=(value:string)=>act(async()=>{root.root.findAllByType(TextInput)[1].props.onChangeText(value);});
  await edit('63');
  expect(labels()).not.toContain('Reveal answer');
  await edit('21');
  await press('Print worksheet');
  expect(print).toHaveBeenCalledWith([52,21]);
  await press('Reveal answer');
  expect(labels()).toContain('31');
  await press('Original problem');
  expect(labels()).toContain('?');
});

test('camera denial keeps manual entry available',async()=>{
  mockGranted=false;
  const close=jest.fn(), scan=jest.fn();
  await act(async()=>{root=create(<PageScanner close={close} scan={scan}/>);});
  await press('Allow camera access');
  expect(labels().join(' ')).toContain('Camera access denied');
  await press('Enter code instead');
  expect(close).toHaveBeenCalledTimes(1);
  expect(scan).not.toHaveBeenCalled();
});
test('scanner rejects unrelated media codes and locks duplicate frames until a retry',async()=>{
  mockGranted=true;
  const scan=jest.fn();
  await act(async()=>{root=create(<PageScanner close={jest.fn()} scan={scan}/>);});
  const frame=(data:string)=>{
    const camera=root.root.findByProps({facing:'back'});
    return act(async()=>{camera.props.onBarcodeScanned({data}); camera.props.onBarcodeScanned({data});});
  };
  await frame('https://example.org/video');
  expect(scan).not.toHaveBeenCalled();
  await press('Retry scan');
  await frame('NEXMAXX:PAGE:1:NX3M43');
  expect(scan).toHaveBeenCalledTimes(1);
  expect(scan).toHaveBeenCalledWith('NX3M43');
});
