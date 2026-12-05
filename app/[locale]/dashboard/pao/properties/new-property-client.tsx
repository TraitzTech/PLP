"use client";

import React, { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { useTranslations } from "@/components/translation-provider";
import { DashboardLayout } from "@/components/dashboard/dashboard-layout";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { ArrowLeft } from "lucide-react";
import { paoService } from "@/services/paoService";
import { propertyTypeService } from "@/services/propertyTypeService";
import type { Landlord, PropertyType } from "@/services/types";
import {
  PaoPropertyForm,
  buildPropertyPayload,
  emptyPropertyFormValues,
  type PaoPropertyFormValues,
} from "@/components/dashboard/pao/pao-property-form";
import { PaoErrorState } from "@/components/dashboard/pao/pao-ui";
import { PaoCaptureEvidence, type PaoGpsCapture } from "@/components/dashboard/pao/pao-capture-evidence";

/** The property-types endpoint has returned both a bare array and a wrapped object historically. */
function normalizePropertyTypes(response: unknown): PropertyType[] {
  if (Array.isArray(response)) return response as PropertyType[];
  const data = (response as { data?: unknown } | null)?.data;
  if (Array.isArray(data)) return data as PropertyType[];
  return [];
}

export default function NewPropertyClient() {
  const t = useTranslations();
  const router = useRouter();
  const searchParams = useSearchParams();
  const landlordIdParam = searchParams.get("landlord_id");

  const [values, setValues] = useState<PaoPropertyFormValues>({
    ...emptyPropertyFormValues,
    landlord_id: landlordIdParam ?? "",
  });
  const [landlords, setLandlords] = useState<Landlord[]>([]);
  const [propertyTypes, setPropertyTypes] = useState<PropertyType[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [photos, setPhotos] = useState<File[]>([]);
  const [video, setVideo] = useState<File | null>(null);
  const [videoDuration, setVideoDuration] = useState(0);
  const [gps, setGps] = useState<PaoGpsCapture | null>(null);
  const [submissionsToday, setSubmissionsToday] = useState<number | null>(null);
  const [dailyLimit, setDailyLimit] = useState<number | null>(null);

  const propertyValidation = buildPropertyPayload(values);
  const submissionIssues: string[] = [];
  if ("error" in propertyValidation) submissionIssues.push(propertyValidation.error);
  if (photos.length < 3 || photos.length > 5) submissionIssues.push("dashboard.pao.properties.form.photosRequired");
  if (!video || videoDuration < 10 || videoDuration > 45) submissionIssues.push("dashboard.pao.properties.form.videoRequired");
  if (!gps) submissionIssues.push("dashboard.pao.properties.form.gpsRequired");
  else if (gps.accuracy > 100) submissionIssues.push("dashboard.pao.properties.form.gpsAccuracy");
  const canSubmit = submissionIssues.length === 0 && !submitting;

  const loadOptions = React.useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const [landlordList, typeResponse] = await Promise.all([
        paoService.getLandlords(),
        propertyTypeService.getAllPropertyTypes(),
      ]);
      setLandlords(Array.isArray(landlordList) ? landlordList : []);
      setPropertyTypes(normalizePropertyTypes(typeResponse));
      try {
        const dailySubmissionLimit = await paoService.getDailyPropertyLimit();
        setSubmissionsToday(dailySubmissionLimit.submissions_today);
        setDailyLimit(dailySubmissionLimit.daily_limit);
      } catch (error) {
        // The server still enforces the configured quota during property creation.
        // A missing quota endpoint must not make the rest of the registration form unusable.
        console.warn("PAO daily property limit could not be loaded; the API will enforce it on submit.", error);
        setSubmissionsToday(null);
        setDailyLimit(null);
      }
    } catch (error: any) {
      console.error("Error loading property form options:", error);
      toast.error(error?.message || t("dashboard.pao.properties.form.loadFormFailed"));
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    loadOptions();
  }, [loadOptions]);

  // Keep the pre-selected landlord in sync once the list arrives.
  useEffect(() => {
    if (!landlordIdParam) return;
    const exists = landlords.some((landlord) => String(landlord.id) === landlordIdParam);
    if (exists) {
      setValues((prev) => (prev.landlord_id ? prev : { ...prev, landlord_id: landlordIdParam }));
    }
  }, [landlordIdParam, landlords]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const result = buildPropertyPayload(values);
    if ("error" in result) {
      toast.error(t(result.error));
      return;
    }

    if (photos.length < 3 || photos.length > 5) {
      toast.error(t("dashboard.pao.properties.form.photosRequired"));
      return;
    }
    if (!video || videoDuration < 10 || videoDuration > 45) {
      toast.error(t("dashboard.pao.properties.form.videoRequired"));
      return;
    }
    if (!gps || gps.accuracy > 100) {
      toast.error(t("dashboard.pao.properties.form.gpsRequired"));
      return;
    }

    setSubmitting(true);
    try {
      const created = await paoService.createProperty({
        ...result.payload,
        photos,
        photo_capture_times: photos.map((photo) => new Date(photo.lastModified).toISOString()),
        live_video: video,
        live_video_duration: videoDuration,
        live_video_capture_method: "camera",
        latitude: gps.latitude,
        longitude: gps.longitude,
        gps_accuracy_m: gps.accuracy,
      });
      toast.success(t("dashboard.pao.properties.form.submitted"));
      router.push(`/dashboard/pao/properties/${created.id}`);
    } catch (error: any) {
      console.error("Error creating property:", error);
      toast.error(error?.message || t("dashboard.pao.properties.form.addFailed"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardLayout userType="pao">
      <div className="space-y-6 max-w-3xl">
        <div className="flex items-center gap-3">
          <Button variant="ghost" className="h-10 px-2" onClick={() => router.back()}>
            <ArrowLeft className="w-4 h-4 mr-1" />
            {t("dashboard.pao.landlordNew.back")}
          </Button>
          <div>
            <h1 className="text-2xl md:text-3xl font-bold text-gray-900">{t("dashboard.pao.properties.form.addTitle")}</h1>
            <p className="text-gray-600 text-sm mt-1">{t("dashboard.pao.properties.form.submissionIntro")}</p>
            {!loading && !failed && dailyLimit !== null && submissionsToday !== null && (
              <p className="text-gray-500 text-sm mt-1">
                {t("dashboard.pao.properties.form.dailyQuota", { count: submissionsToday, limit: dailyLimit })}
              </p>
            )}
          </div>
        </div>

        {failed && !loading ? (
          <PaoErrorState message={t("dashboard.pao.properties.form.loadFormError")} onRetry={loadOptions} />
        ) : loading ? (
          <Card>
            <CardContent className="p-6 space-y-4">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="space-y-2">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-11 w-full" />
                </div>
              ))}
            </CardContent>
          </Card>
        ) : dailyLimit !== null && submissionsToday !== null && submissionsToday >= dailyLimit ? (
            <Card className="border-amber-200 bg-amber-50"><CardContent className="p-5 text-sm text-amber-900">{t("dashboard.pao.properties.form.dailyLimit", { limit: dailyLimit })}</CardContent></Card>
          ) : <>
            {dailyLimit === null && !loading && !failed ? (
              <Card className="border-blue-200 bg-blue-50"><CardContent className="p-4 text-sm text-blue-900">{t("dashboard.pao.properties.form.dailyQuotaUnavailable")}</CardContent></Card>
            ) : null}
            <PaoPropertyForm
            values={values}
            onChange={setValues}
            onSubmit={handleSubmit}
            landlords={landlords}
            propertyTypes={propertyTypes}
            submitting={submitting}
            submitLabel={t("dashboard.pao.properties.form.submit")}
            submittingLabel={t("dashboard.pao.properties.form.submitting")}
            onCancel={() => router.back()}
            canSubmit={canSubmit}
            submissionIssues={submissionIssues}
            evidenceContent={<PaoCaptureEvidence photos={photos} onPhotosChange={setPhotos} video={video} onVideoChange={setVideo} duration={videoDuration} onDurationChange={setVideoDuration} gps={gps} onGpsChange={setGps} />}
            />
          </>}
      </div>
    </DashboardLayout>
  );
}
