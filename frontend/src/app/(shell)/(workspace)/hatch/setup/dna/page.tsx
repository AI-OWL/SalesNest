import { redirect } from 'next/navigation';

/** Company Information is configured under Program administration, not the setup wizard. */
export default function HatchSetupDnaAlias() {
  redirect('/hatch/admin/company-dna');
}
