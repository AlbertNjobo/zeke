"use client";

import { RiEditLine } from "@remixicon/react";
import { useState, useTransition } from "react";
import { updateSupplier } from "@/app/actions";
import { Button } from "@/components/base/buttons/button";
import { Drawer, DrawerBody, DrawerFooter, DrawerHeader, DrawerTrigger } from "@/components/base/drawer/drawer";
import { Input } from "@/components/base/input/input";
import { Select, SelectItem } from "@/components/base/select/select";
import { Textarea } from "@/components/base/textarea/textarea";
import type { Channel, Supplier } from "@/lib/zeke/views";

export function SupplierEditor({ supplier }: { supplier: Supplier }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [name, setName] = useState(supplier.name);
  const [contact, setContact] = useState(supplier.contact);
  const [email, setEmail] = useState(supplier.email);
  const [phone, setPhone] = useState(supplier.phone);
  const [preferredChannel, setPreferredChannel] = useState<Channel>(supplier.preferredChannel);
  const [categories, setCategories] = useState(supplier.categories);
  const [notes, setNotes] = useState(supplier.notes.join("\n"));
  const [error, setError] = useState<string>();

  function resetToProps() {
    setName(supplier.name);
    setContact(supplier.contact);
    setEmail(supplier.email);
    setPhone(supplier.phone);
    setPreferredChannel(supplier.preferredChannel);
    setCategories(supplier.categories);
    setNotes(supplier.notes.join("\n"));
    setError(undefined);
  }

  function handleSave(event: React.FormEvent) {
    event.preventDefault();
    setError(undefined);
    startTransition(async () => {
      const result = await updateSupplier(supplier.id, {
        name,
        contact,
        email,
        phone,
        preferredChannel,
        categories,
        notes: notes.split("\n"),
      });
      if (!result.ok) {
        setError(result.error ?? "Could not save supplier changes.");
        return;
      }
      setOpen(false);
    });
  }

  return (
    <DrawerTrigger
      isOpen={open}
      onOpenChange={(next) => {
        if (next) resetToProps();
        setOpen(next);
      }}
    >
      <Button variant="secondary" size="small" leadingIcon={RiEditLine}>
        Edit details
      </Button>
      <Drawer aria-label={`Edit ${supplier.name}`}>
        <DrawerHeader title={`Edit ${supplier.name}`} />
        <form id="edit-supplier-form" onSubmit={handleSave} className="flex min-h-0 flex-1 flex-col" noValidate>
          <DrawerBody className="flex flex-col gap-4">
            <Input
              name="name"
              autoComplete="off"
              label="Supplier name"
              placeholder="Gulf Medical Supplies…"
              value={name}
              onChange={setName}
              isRequired
            />
            <Input
              name="contact"
              autoComplete="off"
              label="Contact person"
              placeholder="Tariq Al-Mansoor, Sales…"
              value={contact}
              onChange={setContact}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                name="email"
                type="email"
                autoComplete="off"
                label="Email"
                placeholder="sales@supplier.ae…"
                value={email}
                onChange={setEmail}
              />
              <Input
                name="phone"
                type="tel"
                autoComplete="off"
                label="Phone / WhatsApp"
                placeholder="+971 50 000 0000…"
                value={phone}
                onChange={setPhone}
              />
            </div>
            <Select
              label="Preferred channel"
              selectedKey={preferredChannel}
              onSelectionChange={(key) => {
                if (key === "email" || key === "whatsapp" || key === "phone") setPreferredChannel(key);
              }}
            >
              <SelectItem id="email">Email</SelectItem>
              <SelectItem id="whatsapp">WhatsApp</SelectItem>
              <SelectItem id="phone">Phone / SMS</SelectItem>
            </Select>
            <Input
              name="categories"
              autoComplete="off"
              label="Categories"
              placeholder="Medical consumables, gloves, packaging…"
              value={categories}
              onChange={setCategories}
            />
            <Textarea
              name="notes"
              label="Notes Zeke remembers"
              hint="One note per line."
              placeholder="3-day delivery to Dubai…"
              rows={4}
              value={notes}
              onChange={setNotes}
            />
            {error ? (
              <p role="alert" className="text-body-2-regular text-text-error-primary">
                {error}
              </p>
            ) : null}
          </DrawerBody>
          <DrawerFooter className="flex items-center justify-end gap-2">
            <Button type="button" variant="secondary" disabled={pending} onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : "Save changes"}
            </Button>
          </DrawerFooter>
        </form>
      </Drawer>
    </DrawerTrigger>
  );
}
