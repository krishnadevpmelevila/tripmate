import type { DocumentType } from '@tripmate/types';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Camera, FileUp, ImageIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { Banner, Button, Card, Chip, Screen, ScreenHeader, Text, TextField } from '@/components/ui';
import { useUploadDocument, type PickedFile } from '@/features/vehicles/api';
import { documentLabels } from '@/features/vehicles/labels';
import { ApiError } from '@/lib/api/client';

const ID_TYPES: DocumentType[] = ['IDENTITY_AADHAAR', 'IDENTITY_PAN', 'IDENTITY_PASSPORT', 'IDENTITY_VOTER_ID'];

/** dd/mm/yyyy → yyyy-mm-dd, or null if not a real date. */
function parseDate(input: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(input.trim());
  if (!m) return null;
  const iso = `${m[3]}-${m[2]}-${m[1]}`;
  const d = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== iso ? null : iso;
}

/** M-P7 — Add a document: photo, file or camera, plus expiry where the document has one. */
export default function UploadDocumentScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ type: DocumentType; vehicleId?: string; requiresExpiry?: string }>();
  const isIdentity = ID_TYPES.includes(params.type);
  const [type, setType] = useState<DocumentType>(isIdentity ? 'IDENTITY_AADHAAR' : params.type);
  const [file, setFile] = useState<(PickedFile & { name: string; isImage: boolean }) | null>(null);
  const [expiry, setExpiry] = useState('');
  const [last4, setLast4] = useState('');
  const [error, setError] = useState<string>();
  const upload = useUploadDocument();
  const needsExpiry = params.requiresExpiry === '1';
  const label = documentLabels[type];

  const pickImage = async (camera: boolean) => {
    setError(undefined);
    if (camera) {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        setError('Allow camera access in Settings to take a photo, or choose a file instead.');
        return;
      }
    }
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.7, exif: false };
    const res = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    const asset = res.assets?.[0];
    if (res.canceled || !asset) return;
    const mime = asset.mimeType === 'image/png' || asset.mimeType === 'image/webp' ? asset.mimeType : 'image/jpeg';
    setFile({ uri: asset.uri, mimeType: mime, name: asset.fileName ?? 'Photo', isImage: true });
  };

  const pickPdf = async () => {
    setError(undefined);
    const res = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true });
    const asset = res.assets?.[0];
    if (res.canceled || !asset) return;
    setFile({ uri: asset.uri, mimeType: 'application/pdf', name: asset.name, isImage: false });
  };

  const submit = () => {
    if (!file) return;
    const expiresAt = expiry ? parseDate(expiry) : null;
    if (needsExpiry && !expiresAt) {
      setError('Enter the expiry date as DD/MM/YYYY.');
      return;
    }
    upload.mutate(
      { type, vehicleId: params.vehicleId ?? null, file, expiresAt, numberLast4: last4.length === 4 ? last4 : null },
      { onSuccess: () => router.back() },
    );
  };

  const uploadError = upload.error instanceof ApiError ? upload.error.message : upload.error ? 'The upload failed. Try again.' : undefined;

  return (
    <Screen scroll>
      <ScreenHeader title={isIdentity ? 'Government photo ID' : label.title} />
      <View style={styles.body}>
        {isIdentity ? (
          <View style={styles.chips}>
            {ID_TYPES.map((t) => (
              <Chip key={t} label={documentLabels[t].title.replace(' card', '')} selected={type === t} onPress={() => setType(t)} />
            ))}
          </View>
        ) : null}
        <Text variant="callout" color="textSecondary">
          {label.hint} Make sure all four corners are visible and the text is readable.
        </Text>

        {file ? (
          <Card variant="muted">
            <View style={{ gap: 10 }}>
              {file.isImage ? <Image source={{ uri: file.uri }} style={styles.preview} resizeMode="contain" accessibilityLabel="Selected photo" /> : null}
              <Text variant="subhead" numberOfLines={1}>
                {file.name}
              </Text>
              <Button label="Choose a different file" variant="ghost" size="sm" onPress={() => setFile(null)} />
            </View>
          </Card>
        ) : (
          <View style={{ gap: 10 }}>
            <Button label="Take a photo" icon={Camera} variant="secondary" fullWidth onPress={() => void pickImage(true)} />
            <Button label="Choose from photos" icon={ImageIcon} variant="secondary" fullWidth onPress={() => void pickImage(false)} />
            <Button label="Upload a PDF" icon={FileUp} variant="secondary" fullWidth onPress={() => void pickPdf()} />
          </View>
        )}

        {needsExpiry ? (
          <TextField label="Valid until" placeholder="DD/MM/YYYY" value={expiry} onChangeText={setExpiry} keyboardType="numbers-and-punctuation" maxLength={10} />
        ) : null}
        <TextField
          label="Last 4 characters of the number (optional)"
          helper="Helps reviewers match the document. We never store the full number."
          value={last4}
          onChangeText={(t) => setLast4(t.replace(/[^A-Za-z0-9]/g, '').slice(0, 4).toUpperCase())}
          autoCapitalize="characters"
          maxLength={4}
        />
        {error || uploadError ? <Banner tone="danger" title={error ?? uploadError!} /> : null}
        <Button label="Submit for review" fullWidth disabled={!file} loading={upload.isPending} onPress={submit} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: 16, paddingTop: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  preview: { width: '100%', height: 180, borderRadius: 8 },
});
