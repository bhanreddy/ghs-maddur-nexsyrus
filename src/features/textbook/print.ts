import { Alert, Platform } from 'react-native';
import type { PublishedPage } from './client';
import { cards, worksheet } from './worksheet';

export async function printPages(pages: PublishedPage[], numbers?: [number,number]) {
  return printSheet(worksheet(pages,numbers));
}
export const printCards=()=>printSheet(cards());
async function printSheet(html:string) {
  try {
    if (Platform.OS === 'web') {
      const sheet = window.open('','_blank');
      if (!sheet) throw new Error('Popup blocked');
      sheet.opener = null;
      sheet.document.write(html);
      sheet.document.close();
      sheet.focus();
      sheet.print();
    } else {
      const Print=await import('expo-print');
      await Print.printAsync({html});
    }
  } catch {
    Alert.alert('Printing unavailable','Try printing again or continue manually.');
  }
}
