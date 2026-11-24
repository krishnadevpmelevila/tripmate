import type { RequirementStatus } from '@tripmate/types';
import { verificationStatusPresentation, type StatusTone } from '@tripmate/ui';
import { useRouter } from 'expo-router';
import { FileText } from 'lucide-react-native';
import { View } from 'react-native';
import { Card, Divider, ListRow, StatusBadge } from '@/components/ui';
import { documentLabels } from '@/features/vehicles/labels';

const MISSING = { label: 'Not added', tone: 'neutral' as StatusTone };

/** Requirement rows with their status; tapping opens the upload flow for that document. */
export function RequirementList({ requirements, vehicleId }: { requirements: RequirementStatus[]; vehicleId: string | null }) {
  const router = useRouter();
  return (
    <Card padding={0}>
      {requirements.map((r, i) => {
        const personLevel = r.documentType === 'DRIVING_LICENCE' || r.acceptedTypes.length > 1;
        const presentation = r.status === 'MISSING' ? MISSING : verificationStatusPresentation[r.status];
        const label = r.acceptedTypes.length > 1 ? 'Government photo ID' : documentLabels[r.documentType].title;
        const subtitle =
          r.document?.rejectionReason && r.status === 'REJECTED'
            ? `Rejected: ${r.document.rejectionReason}`
            : r.document?.expiresAt
              ? `Valid until ${new Date(r.document.expiresAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`
              : r.status === 'PENDING'
                ? 'With our team for review'
                : undefined;
        return (
          <View key={`${r.documentType}-${i}`}>
            {i > 0 ? <Divider inset={64} /> : null}
            <ListRow
              icon={FileText}
              title={label}
              subtitle={subtitle}
              trailing={<StatusBadge {...presentation} />}
              onPress={() =>
                router.push({
                  pathname: '/verification/upload',
                  params: { type: r.documentType, ...(personLevel || !vehicleId ? {} : { vehicleId }), requiresExpiry: r.requiresExpiry ? '1' : '0' },
                })
              }
            />
          </View>
        );
      })}
    </Card>
  );
}
