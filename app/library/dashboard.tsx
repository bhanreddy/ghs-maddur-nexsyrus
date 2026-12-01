import SelfAttendanceEntry from '../../src/components/attendance/SelfAttendanceEntry';
import LibraryWorkspace from '../../src/features/library/LibraryWorkspace';
import LibraryScreenShell from '../../src/features/library/LibraryScreenShell';
export default function LibraryPage() { return <LibraryScreenShell page="dashboard"><SelfAttendanceEntry /><LibraryWorkspace page="dashboard" /></LibraryScreenShell>; }
