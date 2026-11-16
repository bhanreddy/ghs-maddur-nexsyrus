import ApplyLeave from '../staff/leaves';
import LibraryScreenShell from '../../src/features/library/LibraryScreenShell';

export default function LibraryLeaves() {
  return <LibraryScreenShell page="leaves"><ApplyLeave embedded /></LibraryScreenShell>;
}
