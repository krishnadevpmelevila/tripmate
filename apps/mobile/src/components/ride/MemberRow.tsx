import type { PublicMember } from '@tripmate/types';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { Avatar, Text } from '@/components/ui';
import { memberName } from '@/features/mobility/format';

/** Name, verification and trust signals — never contact details. */
export function MemberRow({ member, detail, trailing, size = 44 }: { member: PublicMember; detail?: string; trailing?: ReactNode; size?: number }) {
  const trust = [
    member.ratingAverage !== null ? `${member.ratingAverage.toFixed(1)} ★` : member.completedTrips ? null : 'New member',
    member.completedTrips ? `${member.completedTrips} ${member.completedTrips === 1 ? 'trip' : 'trips'}` : null,
    member.reliabilityScore < 100 ? `${Math.round(member.reliabilityScore)}% reliable` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Avatar name={memberName(member)} size={size} verified={member.verified} />
      <View style={{ flex: 1, gap: 1 }}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {memberName(member)}
        </Text>
        <Text variant="footnote" color="textSecondary" numberOfLines={1}>
          {detail ?? trust}
        </Text>
      </View>
      {trailing}
    </View>
  );
}
