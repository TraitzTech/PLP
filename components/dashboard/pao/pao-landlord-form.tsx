"use client";

import React from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Save, User } from "lucide-react";
import { useTranslations } from "@/components/translation-provider";
import type { Landlord, LandlordRequest } from "@/services/types";

export type PaoLandlordFormValues = {
  name: string;
  phone: string;
  email: string;
  region: string;
  city: string;
  location: string;
  contact_verified: boolean;
  notes: string;
};

export const emptyLandlordFormValues: PaoLandlordFormValues = {
  name: "",
  phone: "",
  email: "",
  region: "",
  city: "",
  location: "",
  contact_verified: false,
  notes: "",
};

export function normalizeCameroonPhone(phone: string): string {
  return phone.replace(/\D/g, "").replace(/^237/, "");
}

export function landlordToFormValues(landlord: Landlord): PaoLandlordFormValues {
  return {
    name: landlord.name ?? "",
    phone: landlord.phone ?? "",
    email: landlord.email ?? "",
    region: landlord.region ?? "",
    city: landlord.city ?? "",
    location: landlord.location ?? "",
    contact_verified: Boolean(landlord.contact_verified),
    notes: landlord.notes ?? "",
  };
}

/** Validate + convert. Optional text fields are sent as null when blank. */
export function buildLandlordPayload(
  values: PaoLandlordFormValues
): { payload: LandlordRequest } | { error: string } {
  if (!values.name.trim()) return { error: "dashboard.pao.landlordNew.validation.nameRequired" };
  const phone = normalizeCameroonPhone(values.phone);
  if (!phone) return { error: "dashboard.pao.landlordNew.validation.phoneRequired" };
  if (!/^6\d{8}$/.test(phone)) return { error: "dashboard.pao.landlordNew.validation.phoneInvalid" };

  const orNull = (value: string) => (value.trim() === "" ? null : value.trim());

  return {
    payload: {
      name: values.name.trim(),
      phone,
      email: orNull(values.email),
      region: orNull(values.region),
      city: orNull(values.city),
      location: orNull(values.location),
      contact_verified: values.contact_verified,
      notes: orNull(values.notes),
    },
  };
}

interface PaoLandlordFormProps {
  values: PaoLandlordFormValues;
  onChange: (values: PaoLandlordFormValues) => void;
  onSubmit: (e: React.FormEvent) => void;
  submitting: boolean;
  submitLabel: string;
  submittingLabel: string;
  onCancel?: () => void;
}

export function PaoLandlordForm({
  values,
  onChange,
  onSubmit,
  submitting,
  submitLabel,
  submittingLabel,
  onCancel,
}: PaoLandlordFormProps) {
  const t = useTranslations();
  const set = <K extends keyof PaoLandlordFormValues>(key: K, value: PaoLandlordFormValues[K]) =>
    onChange({ ...values, [key]: value });

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <User className="w-5 h-5" />
            {t("dashboard.pao.landlordNew.fields.detailsTitle")}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="name">{t("dashboard.pao.landlordNew.fields.name")}</Label>
            <Input
              id="name"
              className="h-11"
              value={values.name}
              onChange={(e) => set("name", e.target.value)}
              placeholder={t("dashboard.pao.landlordNew.fields.namePlaceholder")}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="phone">{t("dashboard.pao.landlordNew.fields.phone")}</Label>
            <Input
              id="phone"
              type="tel"
              inputMode="tel"
              className="h-11"
              value={values.phone}
              onChange={(e) => set("phone", e.target.value)}
              placeholder={t("dashboard.pao.landlordNew.fields.phonePlaceholder")}
              maxLength={16}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="email">{t("dashboard.pao.landlordNew.fields.email")}</Label>
            <Input
              id="email"
              type="email"
              className="h-11"
              value={values.email}
              onChange={(e) => set("email", e.target.value)}
              placeholder={t("dashboard.pao.landlordNew.fields.optional")}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="region">{t("dashboard.pao.landlordNew.fields.region")}</Label>
              <Input
                id="region"
                className="h-11"
                value={values.region}
                onChange={(e) => set("region", e.target.value)}
                placeholder={t("dashboard.pao.landlordNew.fields.regionPlaceholder")}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="city">{t("dashboard.pao.landlordNew.fields.city")}</Label>
              <Input
                id="city"
                className="h-11"
                value={values.city}
                onChange={(e) => set("city", e.target.value)}
                placeholder={t("dashboard.pao.landlordNew.fields.cityPlaceholder")}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="location">{t("dashboard.pao.landlordNew.fields.location")}</Label>
            <Input
              id="location"
              className="h-11"
              value={values.location}
              onChange={(e) => set("location", e.target.value)}
              placeholder={t("dashboard.pao.landlordNew.fields.optional")}
            />
          </div>

          <label className="flex items-center gap-3 rounded-lg border p-3 cursor-pointer min-h-[44px]">
            <Checkbox
              checked={values.contact_verified}
              onCheckedChange={(checked) => set("contact_verified", checked === true)}
            />
            <span className="text-sm font-medium">
              {t("dashboard.pao.ui.contactVerified")}
            </span>
          </label>

          <div className="space-y-2">
            <Label htmlFor="notes">{t("dashboard.pao.landlordNew.fields.notes")}</Label>
            <Textarea
              id="notes"
              rows={4}
              value={values.notes}
              onChange={(e) => set("notes", e.target.value)}
              placeholder={t("dashboard.pao.landlordNew.fields.notesPlaceholder")}
            />
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3">
        {onCancel ? (
          <Button type="button" variant="outline" className="h-11" onClick={onCancel}>
            {t("dashboard.pao.landlordNew.cancel")}
          </Button>
        ) : null}
        <Button
          type="submit"
          className="h-11 bg-plp-purple hover:bg-plp-purple/90 text-white"
          disabled={submitting}
        >
          <Save className="w-4 h-4 mr-2" />
          {submitting ? submittingLabel : submitLabel}
        </Button>
      </div>
    </form>
  );
}
