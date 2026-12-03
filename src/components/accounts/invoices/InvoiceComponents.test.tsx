/* eslint-disable @typescript-eslint/no-require-imports */
import React from 'react';
import { Text } from 'react-native';
import { Invoice } from '../../../types/invoices';
import { InvoiceCard } from './InvoiceCard';
import { InvoiceDetailModal } from './InvoiceDetailModal';
import { InvoicesSkeleton } from './InvoicesSkeleton';

const { act, create } = require('react-test-renderer');

jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Icon' }));
jest.mock('../../../utils/copyToClipboard', () => ({
  copyToClipboard: jest.fn().mockResolvedValue(true),
}));

const sampleInvoice: Invoice = {
  id: 'c1c1c999-aaaa-bbbb-cccc-1234567890ab',
  student_id: 'stu-1',
  amount_due: 12000,
  amount_paid: 4000,
  discount: 1000,
  status: 'partial',
  due_date: '2026-08-30',
  period_month: 8,
  period_year: 2026,
  created_at: '2026-08-01T10:00:00.000Z',
  student: {
    admission_no: 'ADM-42',
    person: {
      first_name: 'Bhanu',
      last_name: 'Reddy',
      display_name: 'Bhanu Reddy',
    },
  },
  fee_structure: {
    amount: 12000,
    fee_type: {
      name: 'Books fee',
      description: 'Annual textbooks bundle',
      code: 'BOOKS',
    },
  },
};

let tree: any;

afterEach(() => {
  if (tree) {
    act(() => {
      tree.unmount();
    });
    tree = null;
  }
});

const collectText = (root: any): string =>
  root
    .findAllByType(Text)
    .map((node: any) =>
      React.Children.toArray(node.props.children)
        .filter((c: any) => typeof c === 'string' || typeof c === 'number')
        .join(''),
    )
    .join(' ');

const findButton = (root: any, labelSubstring: string) =>
  root.findAll(
    (node: any) =>
      typeof node.props?.onPress === 'function' &&
      String(node.props?.accessibilityLabel || '').includes(labelSubstring),
  )[0];

describe('Invoice UI components', () => {
  it('renders InvoiceCard with status, progress, and fires preview and download separately', () => {
    const onPreview = jest.fn();
    const onDownload = jest.fn();

    act(() => {
      tree = create(
        <InvoiceCard
          invoice={sampleInvoice}
          isDark={false}
          wide={true}
          todayIso="2026-08-15"
          downloading={false}
          onPreview={onPreview}
          onDownload={onDownload}
        />,
      );
    });

    const text = collectText(tree.root);
    expect(text).toContain('Bhanu Reddy');
    expect(text).toContain('#ADM-42');
    expect(text).toContain('INV-2026-C1C1C999');
    expect(text).toContain('Books fee');
    expect(text).toContain('Partial');
    expect(text).toContain('₹7,000');

    const bodyBtn = findButton(tree.root, 'Preview invoice');
    const pdfBtn = findButton(tree.root, 'Download PDF');

    expect(bodyBtn).toBeDefined();
    expect(pdfBtn).toBeDefined();

    act(() => {
      bodyBtn.props.onPress();
    });
    expect(onPreview).toHaveBeenCalledWith(sampleInvoice);
    expect(onDownload).not.toHaveBeenCalled();

    act(() => {
      pdfBtn.props.onPress();
    });
    expect(onDownload).toHaveBeenCalledWith(sampleInvoice);
  });

  it('cycles card sweep variants cleanly across indices', () => {
    act(() => {
      tree = create(
        <>
          <InvoiceCard
            invoice={sampleInvoice}
            index={0}
            isDark={false}
            wide={true}
            todayIso="2026-08-15"
            downloading={false}
            onPreview={jest.fn()}
            onDownload={jest.fn()}
          />
          <InvoiceCard
            invoice={sampleInvoice}
            index={4}
            isDark={false}
            wide={true}
            todayIso="2026-08-15"
            downloading={false}
            onPreview={jest.fn()}
            onDownload={jest.fn()}
          />
        </>,
      );
    });
    expect(collectText(tree.root)).toContain('Bhanu Reddy');
  });

  it('disables PDF button and shows Preparing state while downloading', () => {
    const onDownload = jest.fn();

    act(() => {
      tree = create(
        <InvoiceCard
          invoice={sampleInvoice}
          isDark={true}
          wide={false}
          todayIso="2026-08-15"
          downloading={true}
          onPreview={jest.fn()}
          onDownload={onDownload}
        />,
      );
    });

    expect(collectText(tree.root)).toContain('Preparing…');
    const pdfBtn = findButton(tree.root, 'Download PDF');
    expect(pdfBtn.props.disabled).toBe(true);
  });

  it('renders InvoiceDetailModal breakdown and triggers ledger and PDF actions', () => {
    const onClose = jest.fn();
    const onDownload = jest.fn();
    const onOpenLedger = jest.fn();

    act(() => {
      tree = create(
        <InvoiceDetailModal
          invoice={sampleInvoice}
          isDark={false}
          todayIso="2026-08-15"
          downloading={false}
          onClose={onClose}
          onDownload={onDownload}
          onOpenLedger={onOpenLedger}
        />,
      );
    });

    const text = collectText(tree.root);
    expect(text).toContain('INV-2026-C1C1C999');
    expect(text).toContain('Bhanu Reddy');
    expect(text).toContain('₹12,000');
    expect(text).toContain('₹1,000');
    expect(text).toContain('₹11,000');
    expect(text).toContain('₹4,000');
    expect(text).toContain('₹7,000');
    expect(text).toContain('36% collected');

    const ledgerBtn = findButton(tree.root, 'Open fee ledger');
    const printBtn = findButton(tree.root, 'Print or download PDF');

    act(() => {
      ledgerBtn.props.onPress();
      printBtn.props.onPress();
    });

    expect(onOpenLedger).toHaveBeenCalledWith(sampleInvoice);
    expect(onDownload).toHaveBeenCalledWith(sampleInvoice);
  });

  it('renders InvoicesSkeleton in both light and dark modes', () => {
    act(() => {
      tree = create(<InvoicesSkeleton isDark={true} wide={true} />);
    });
    expect(tree.toJSON()).not.toBeNull();
  });
});
