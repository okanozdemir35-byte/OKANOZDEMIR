import React, { useEffect, useState } from "react";
import api, { formatApiError } from "@/lib/api";
import { PageHeader } from "@/components/app/PageHeader";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { toast } from "sonner";
import { Plus, Trash, PencilSimple } from "@phosphor-icons/react";

const EMPTY = { email: "", password: "", name: "", role: "YONETICI" };

export default function Kullanicilar() {
  const [users, setUsers] = useState([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState(null);

  const load = async () => setUsers((await api.get("/users")).data);
  useEffect(() => { load(); }, []);

  const openCreate = () => { setForm(EMPTY); setEditingId(null); setDialogOpen(true); };
  const openEdit = (u) => { setForm({ ...u, password: "" }); setEditingId(u.id); setDialogOpen(true); };

  const save = async () => {
    try {
      if (editingId) {
        const payload = { name: form.name, role: form.role };
        if (form.password) payload.password = form.password;
        await api.patch(`/users/${editingId}`, payload);
        toast.success("Güncellendi");
      } else {
        if (!form.password) return toast.error("Şifre zorunlu");
        await api.post("/users", form);
        toast.success("Kullanıcı eklendi");
      }
      setDialogOpen(false); load();
    } catch (e) { toast.error(formatApiError(e)); }
  };

  const remove = async (u) => {
    if (!window.confirm(`${u.name} silinsin mi?`)) return;
    try { await api.delete(`/users/${u.id}`); toast.success("Silindi"); load(); }
    catch (e) { toast.error(formatApiError(e)); }
  };

  return (
    <div>
      <PageHeader title="Kullanıcılar" subtitle="İK ve yönetici hesapları">
        <Button className="bg-[#1E3A8A] hover:bg-[#1E40AF]" onClick={openCreate} data-testid="add-user">
          <Plus size={16} /> <span className="ml-1">Yeni Kullanıcı</span>
        </Button>
      </PageHeader>

      <Card className="overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wider text-slate-500 bg-slate-50 border-b border-slate-200">
              <th className="py-3 px-4">Ad Soyad</th>
              <th className="py-3 px-4">E-posta</th>
              <th className="py-3 px-4">Rol</th>
              <th className="py-3 px-4 w-24">İşlem</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-b border-slate-100 hover:bg-slate-50">
                <td className="py-2.5 px-4 font-medium text-slate-900">{u.name}</td>
                <td className="py-2.5 px-4 text-slate-700 font-mono text-xs">{u.email}</td>
                <td className="py-2.5 px-4">
                  <span className={`text-xs font-semibold px-2 py-0.5 rounded ${u.role === "IK" ? "bg-blue-100 text-blue-800" : "bg-slate-100 text-slate-700"}`}>
                    {u.role === "IK" ? "İK" : "Yönetici"}
                  </span>
                </td>
                <td className="py-2.5 px-4">
                  <div className="flex gap-1">
                    <button onClick={() => openEdit(u)} className="p-1.5 rounded hover:bg-slate-200 text-slate-700" data-testid={`edit-user-${u.email}`}>
                      <PencilSimple size={16} />
                    </button>
                    <button onClick={() => remove(u)} className="p-1.5 rounded hover:bg-red-100 text-red-700" data-testid={`del-user-${u.email}`}>
                      <Trash size={16} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="bg-white">
          <DialogHeader><DialogTitle>{editingId ? "Kullanıcıyı Düzenle" : "Yeni Kullanıcı"}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Ad Soyad</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} data-testid="user-name" />
            </div>
            {!editingId && (
              <div>
                <Label>E-posta</Label>
                <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} data-testid="user-email" />
              </div>
            )}
            <div>
              <Label>{editingId ? "Yeni Şifre (opsiyonel)" : "Şifre"}</Label>
              <Input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} data-testid="user-password" />
            </div>
            <div>
              <Label>Rol</Label>
              <Select value={form.role} onValueChange={(v) => setForm({ ...form, role: v })}>
                <SelectTrigger data-testid="user-role"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="YONETICI">Yönetici</SelectItem>
                  <SelectItem value="IK">İK (Admin)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>İptal</Button>
            <Button onClick={save} className="bg-[#1E3A8A] hover:bg-[#1E40AF]" data-testid="user-save">Kaydet</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
