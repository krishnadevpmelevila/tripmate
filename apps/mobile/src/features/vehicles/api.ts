import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { DocumentSummary, DocumentType, UploadIntent, Vehicle, VerificationOverview } from '@tripmate/types';
import type { CreateVehicleBody } from '@tripmate/validation';
import { ApiError, apiFetch } from '@/lib/api/client';
import { readFileBytes, sha256Hex } from '@/lib/files';

export const vehicleKeys = {
  list: ['vehicles'] as const,
  detail: (id: string) => ['vehicles', id] as const,
  verification: ['verification'] as const,
};

export function useVehicles() {
  return useQuery({ queryKey: vehicleKeys.list, queryFn: ({ signal }) => apiFetch<Vehicle[]>('/api/v1/vehicles', { signal }) });
}

export function useVerification() {
  return useQuery({
    queryKey: vehicleKeys.verification,
    queryFn: ({ signal }) => apiFetch<VerificationOverview>('/api/v1/verification', { signal }),
  });
}

export function useCreateVehicle() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateVehicleBody) => apiFetch<Vehicle>('/api/v1/vehicles', { method: 'POST', body }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: vehicleKeys.list });
      void qc.invalidateQueries({ queryKey: vehicleKeys.verification });
    },
  });
}

export function useRemoveVehicle() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiFetch<void>(`/api/v1/vehicles/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: vehicleKeys.list });
      void qc.invalidateQueries({ queryKey: vehicleKeys.verification });
    },
  });
}

export interface PickedFile {
  uri: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf';
}

export interface UploadInput {
  type: DocumentType;
  vehicleId: string | null;
  file: PickedFile;
  expiresAt: string | null;
  numberLast4: string | null;
}

/**
 * Uploads a document: hash locally → get a URL bound to that hash → PUT the bytes straight to
 * storage → confirm. The server re-checks size, checksum and real file type.
 */
export function useUploadDocument() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: UploadInput) => {
      const bytes = await readFileBytes(input.file.uri);
      const intent = await apiFetch<UploadIntent>('/api/v1/documents/uploads', {
        method: 'POST',
        body: { type: input.type, vehicleId: input.vehicleId, mimeType: input.file.mimeType, sizeBytes: bytes.byteLength, sha256: await sha256Hex(bytes) },
      });
      const put = await fetch(intent.uploadUrl, { method: 'PUT', headers: intent.headers, body: bytes.buffer }).catch(() => null);
      if (!put?.ok) throw new ApiError(put?.status ?? 0, 'UPLOAD_FAILED', 'The upload didn’t go through. Check your connection and try again.');
      return apiFetch<DocumentSummary>('/api/v1/documents', {
        method: 'POST',
        body: { uploadId: intent.uploadId, expiresAt: input.expiresAt, numberLast4: input.numberLast4 },
      });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: vehicleKeys.verification }),
  });
}
