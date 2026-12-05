"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { useTranslations } from "@/components/translation-provider";
import { DashboardLayout } from "@/components/dashboard/dashboard-layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowLeft, AlertTriangle, ImagePlus, User, Phone, Camera } from "lucide-react";
import { paoService } from "@/services/paoService";
import { propertyTypeService } from "@/services/propertyTypeService";
import type { Landlord, PaoProperty, PropertyType } from "@/services/types";
import {
  PaoPropertyForm,
  buildPropertyPayload,
  propertyToFormValues,
  emptyPropertyFormValues,
  type PaoPropertyFormValues,
} from "@/components/dashboard/pao/pao-property-form";
import {
  PaoErrorState,
  VerificationBadge,
  AvailabilityBadge,
  formatDate,
  formatXAF,
} from "@/components/dashboard/pao/pao-ui";
import { resolveListingImageObjectSrc, resolveListingVideoObjectSrc } from "@/lib/listingMedia";
import { PaoCaptureEvidence } from "@/components/dashboard/pao/pao-capture-evidence";

function normalizePropertyTypes(response: unknown): PropertyType[] {
  if (Array.isArray(response)) return response as PropertyType[];
  const data = (response as { data?: unknown } | null)?.data;
  if (Array.isArray(data)) return data as PropertyType[];
  return [];
}

export default function PaoPropertyDetailPage() {
  const router = useRouter();
  const t = useTranslations();
  const params = useParams();
  const rawId = params?.id;
  const propertyId = Array.isArray(rawId) ? rawId[0] : rawId;

  const [property, setProperty] = useState<PaoProperty | null>(null);
  const [values, setValues] = useState<PaoPropertyFormValues>(emptyPropertyFormValues);
  const [landlords, setLandlords] = useState<Landlord[]>([]);
  const [propertyTypes, setPropertyTypes] = useState<PropertyType[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [replacementPhotos, setReplacementPhotos] = useState<File[]>([]);
  const [replacementVideo, setReplacementVideo] = useState<File | null>(null);
  const [replacementVideoDuration, setReplacementVideoDuration] = useState(0);
  const [savingAvailability, setSavingAvailability] = useState(false);

  const loadAll = useCallback(async () => {
    if (!propertyId) return;
    setLoading(true);
    setFailed(false);
    try {
      const [fetched, landlordList, typeResponse] = await Promise.all([
        paoService.getProperty(propertyId),
        paoService.getLandlords().catch(() => [] as Landlord[]),
        propertyTypeService.getAllPropertyTypes().catch(() => [] as PropertyType[]),
      ]);
      setProperty(fetched);
      setValues(propertyToFormValues(fetched));
      // Fall back to the property's own landlord so the form is still usable
      // if the landlord list request fails.
      const resolvedLandlords = Array.isArray(landlordList) ? [...landlordList] : [];
      if (resolvedLandlords.length === 0 && fetched.landlord) {
        resolvedLandlords.push(fetched.landlord);
      }
      setLandlords(resolvedLandlords);
      setPropertyTypes(normalizePropertyTypes(typeResponse));
    } catch (error: any) {
      console.error("Error loading property:", error);
      toast.error(error?.message || t("dashboard.pao.properties.errors.loadFailed"));
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [propertyId, t]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!propertyId || saving) return;

    const result = buildPropertyPayload(values);
    if ("error" in result) {
      toast.error(t(result.error));
      return;
    }

    if (replacementPhotos.length > 0 && (replacementPhotos.length < 3 || replacementPhotos.length > 5)) {
      toast.error(t("dashboard.pao.properties.form.photosRequired"));
      return;
    }
    if (replacementVideo && (replacementVideoDuration < 10 || replacementVideoDuration > 45)) {
      toast.error(t("dashboard.pao.properties.form.videoRequired"));
      return;
    }

    const wasNeedingCorrection = property?.verification_status === "needs_correction";

    setSaving(true);
    try {
      const updatePayload = {
        ...result.payload,
        ...(replacementPhotos.length > 0 ? {
          photos: replacementPhotos,
          photo_capture_times: replacementPhotos.map((photo) => new Date(photo.lastModified).toISOString()),
        } : {}),
        ...(replacementVideo ? {
          live_video: replacementVideo,
          live_video_duration: replacementVideoDuration,
          live_video_capture_method: "camera" as const,
        } : {}),
      };
      const updated = await paoService.updateProperty(propertyId, updatePayload);
      setProperty(updated);
      setValues(propertyToFormValues(updated));
      setReplacementPhotos([]);
      setReplacementVideo(null);
      setReplacementVideoDuration(0);
      toast.success(
        wasNeedingCorrection
          ? t("dashboard.pao.properties.form.resubmitted")
          : t("dashboard.pao.properties.form.updated")
      );
    } catch (error: any) {
      console.error("Error updating property:", error);
      toast.error(error?.message || t("dashboard.pao.properties.form.updateFailed"));
    } finally {
      setSaving(false);
    }
  };

  const images = property?.images ?? [];

  const handleAvailabilityChange = async (availabilityStatus: string) => {
    if (!propertyId || savingAvailability) return;
    setSavingAvailability(true);
    try {
      const updated = await paoService.updateAvailability(propertyId, availabilityStatus);
      setProperty(updated);
      toast.success(t("dashboard.pao.properties.form.availabilityUpdated"));
    } catch (error: any) {
      toast.error(error?.message || t("dashboard.pao.properties.form.availabilityUpdateFailed"));
    } finally {
      setSavingAvailability(false);
    }
  };

  return (
    <DashboardLayout userType="pao">
      <div className="space-y-6 max-w-3xl">
        <div className="flex items-center gap-3">
          <Button variant="ghost" className="h-10 px-2" onClick={() => router.back()}>
            <ArrowLeft className="w-4 h-4 mr-1" />
            {t("dashboard.pao.landlordDetail.back")}
          </Button>
          <div className="min-w-0">
            <h1 className="text-2xl md:text-3xl font-bold text-gray-900 line-clamp-2">
              {loading ? t("dashboard.pao.properties.form.detailTitleFallback") : property?.title || t("dashboard.pao.properties.untitledProperty")}
            </h1>
            {!loading && property ? (
              <div className="flex flex-wrap items-center gap-2 mt-2">
                <VerificationBadge status={property.verification_status} />
                <AvailabilityBadge status={property.availability_status} />
                <span className="text-sm font-semibold text-plp-purple">
                  {formatXAF(property.price)}
                </span>
              </div>
            ) : null}
          </div>
        </div>

        {failed && !loading ? (
          <PaoErrorState message={t("dashboard.pao.properties.errors.loadFailed")} onRetry={loadAll} />
        ) : loading ? (
          <div className="space-y-4">
            <Skeleton className="h-24 w-full" />
            <Card>
              <CardContent className="p-6 space-y-4">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="space-y-2">
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="h-11 w-full" />
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        ) : property ? (
          <>
            {/* Correction notice */}
            {property.verification_status === "needs_correction" ? (
              <Card className="border-red-300 bg-red-50">
                <CardContent className="p-4 flex gap-3">
                  <AlertTriangle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-red-900">{t("dashboard.pao.properties.form.needsCorrection")}</p>
                    <p className="text-sm text-red-800 mt-1 whitespace-pre-line">
                      {property.verification_notes ||
                        t("dashboard.pao.properties.form.correctionHelp")}
                    </p>
                  </div>
                </CardContent>
              </Card>
            ) : null}

            {property.verification_status === "needs_correction" ? (
              <Card className="border-plp-purple/20">
                <CardHeader>
                  <CardTitle>{t("dashboard.pao.properties.form.correctionEditTitle")}</CardTitle>
                </CardHeader>
                <CardContent>
                  <PaoPropertyForm
                    values={values}
                    onChange={setValues}
                    onSubmit={handleSubmit}
                    landlords={landlords}
                    propertyTypes={propertyTypes}
                    submitting={saving}
                    submitLabel={t("dashboard.pao.properties.form.resubmit")}
                    submittingLabel={t("dashboard.pao.properties.form.resubmitting")}
                    onCancel={() => router.back()}
                    evidenceContent={(
                      <div className="space-y-3">
                        <p className="text-sm text-gray-600">{t("dashboard.pao.properties.form.correctionEditHelp")}</p>
                        <PaoCaptureEvidence
                          photos={replacementPhotos}
                          onPhotosChange={setReplacementPhotos}
                          video={replacementVideo}
                          onVideoChange={setReplacementVideo}
                          duration={replacementVideoDuration}
                          onDurationChange={setReplacementVideoDuration}
                          gps={null}
                          onGpsChange={() => undefined}
                          showGps={false}
                        />
                      </div>
                    )}
                  />
                </CardContent>
              </Card>
            ) : null}

            {property.verification_status === "rejected" && property.verification_notes ? (
              <Card className="border-amber-300 bg-amber-50">
                <CardContent className="p-4 flex gap-3">
                  <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-amber-900">{t("dashboard.pao.properties.form.rejected")}</p>
                    <p className="text-sm text-amber-800 mt-1 whitespace-pre-line">
                      {property.verification_notes}
                    </p>
                  </div>
                </CardContent>
              </Card>
            ) : null}

            {/* Landlord summary */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg">
                  <User className="w-5 h-5" />
                  {t("dashboard.pao.properties.form.landlord")}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {property.landlord ? (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-medium text-gray-900">{property.landlord.name}</p>
                      <p className="flex items-center gap-1 text-sm text-gray-600 mt-1">
                        <Phone className="w-3.5 h-3.5" />
                        {property.landlord.phone}
                      </p>
                    </div>
                    <Link href={`/dashboard/pao/landlords/${property.landlord.id}`}>
                      <Button variant="outline" className="h-10">
                        {t("dashboard.pao.properties.form.viewLandlord")}
                      </Button>
                    </Link>
                  </div>
                ) : (
                  <p className="text-sm text-gray-500">{t("dashboard.pao.properties.form.landlordUnavailable")}</p>
                )}
                {property.verified_at ? (
                  <p className="text-xs text-gray-500 mt-4">
                    {t("dashboard.pao.properties.form.verifiedOn", { date: formatDate(property.verified_at) })}
                  </p>
                ) : null}
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>{t("dashboard.pao.properties.form.availability")}</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <label htmlFor="pao-availability" className="text-sm font-medium">{t("dashboard.pao.properties.form.availabilityLabel")}</label>
                <select id="pao-availability" value={property.availability_status || "availability_pending"} onChange={(event) => handleAvailabilityChange(event.target.value)} disabled={savingAvailability} className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm">
                  <option value="available">{t("dashboard.pao.ui.availabilityStatus.available")}</option>
                  <option value="availability_pending">{t("dashboard.pao.ui.availabilityStatus.availabilityPending")}</option>
                  <option value="rented">{t("dashboard.pao.ui.availabilityStatus.rented")}</option>
                  <option value="sold">{t("dashboard.pao.ui.availabilityStatus.sold")}</option>
                  <option value="unavailable">{t("dashboard.pao.ui.availabilityStatus.unavailable")}</option>
                </select>
              </CardContent>
            </Card>

            {/* Photos */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg">
                  <Camera className="w-5 h-5" />
                  {t("dashboard.pao.properties.form.photos", { count: images.length })}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {images.length > 0 ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {images.map((image) => {
                      const src = resolveListingImageObjectSrc(image);
                      return (
                        <div
                          key={image.id}
                          className="aspect-square rounded-lg overflow-hidden border bg-gray-100"
                        >
                          {src ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={src}
                              alt={image.alt_text || property.title || t("dashboard.pao.properties.form.propertyPhotoAlt")}
                              className="w-full h-full object-cover"
                              loading="lazy"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center">
                              <ImagePlus className="w-6 h-6 text-gray-400" />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-sm text-gray-500">
                    {t("dashboard.pao.properties.form.noPhotos")}
                  </p>
                )}

                <p className="border-t pt-3 text-xs text-gray-500">{property.verification_status === "needs_correction" ? t("dashboard.pao.properties.form.correctionPhotosHelp") : t("dashboard.pao.properties.form.evidenceLocked")}</p>
              </CardContent>
            </Card>

            {property.videos?.length ? (
              <Card>
                <CardHeader><CardTitle>{t("dashboard.pao.properties.form.liveVideo")}</CardTitle></CardHeader>
                <CardContent className="space-y-2">
                  {property.videos.map((video) => {
                    const src = resolveListingVideoObjectSrc(video);
                    return (
                      <div key={video.id} className="space-y-2 rounded-lg border p-3 text-sm">
                        <p>{video.duration_seconds ? `${video.duration_seconds}s` : t("dashboard.pao.properties.form.video")} · {video.capture_method === "camera" ? t("dashboard.pao.properties.form.videoCapturedOnSite") : t("dashboard.pao.properties.form.videoSubmitted")}</p>
                        {src ? <video controls playsInline preload="metadata" className="w-full max-h-80 rounded-lg bg-black" src={src}>{t("dashboard.pao.properties.form.videoPlaybackUnsupported")}</video> : <p className="text-sm text-amber-700">{t("dashboard.pao.properties.form.videoUnavailable")}</p>}
                      </div>
                    );
                  })}
                  <p className="text-xs text-gray-500">{property.verification_status === "needs_correction" ? t("dashboard.pao.properties.form.correctionVideoHelp") : t("dashboard.pao.properties.form.evidenceReadOnly")}</p>
                </CardContent>
              </Card>
            ) : null}
          </>
        ) : null}
      </div>
    </DashboardLayout>
  );
}
