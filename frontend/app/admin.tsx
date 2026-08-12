import { MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, { FadeInDown } from "react-native-reanimated";
import { parkingApi } from "@/src/api";
import { AdminStats, Booking, Slot, SlotStatus, Zone } from "@/src/types";

const COLORS = { primary: "#0066FF", ink: "#0F172A", muted: "#64748B", bg: "#F8FAFC", line: "#E2E8F0", white: "#FFFFFF", green: "#10B981", yellow: "#F59E0B", red: "#EF4444", navy: "#0B2D63" };
type Section = "overview" | "slots" | "reservations" | "zones";
const SECTIONS: { key: Section; label: string; icon: keyof typeof MaterialCommunityIcons.glyphMap }[] = [
  { key: "overview", label: "Overview", icon: "chart-box-outline" },
  { key: "slots", label: "Slots", icon: "grid" },
  { key: "reservations", label: "Reservations", icon: "ticket-confirmation-outline" },
  { key: "zones", label: "Zones", icon: "map-outline" },
];

function statusColor(status: SlotStatus) { return status === "available" ? COLORS.green : status === "soon" ? COLORS.yellow : status === "reserved" ? COLORS.primary : COLORS.red; }
function statusShort(status: SlotStatus) { return status === "available" ? "Open" : status === "soon" ? "Soon" : status === "reserved" ? "Booked" : "Full"; }
function formatTime(iso: string) { return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }); }

export default function AdminDashboard() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [authorized, setAuthorized] = useState(false);
  const [passcode, setPasscode] = useState("");
  const [authError, setAuthError] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  const [section, setSection] = useState<Section>("overview");
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [reservations, setReservations] = useState<Booking[]>([]);
  const [zones, setZones] = useState<Zone[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState("");
  const [showSlotForm, setShowSlotForm] = useState(false);
  const [showZoneForm, setShowZoneForm] = useState(false);

  const loadAll = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const [s, sl, rv, zn] = await Promise.all([parkingApi.adminStats(), parkingApi.slots(), parkingApi.reservations(), parkingApi.zones()]);
      setStats(s); setSlots(sl); setReservations(rv); setZones(zn);
    } catch (error) { setToast(error instanceof Error ? error.message : "Could not load admin data"); }
    finally { setLoading(false); setRefreshing(false); }
  }, []);

  useEffect(() => { if (authorized) loadAll(); }, [authorized, loadAll]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 2600); return () => clearTimeout(t); }, [toast]);

  const login = async () => {
    if (!passcode.trim()) { setAuthError("Enter the admin passcode"); return; }
    setAuthLoading(true); setAuthError("");
    try { await parkingApi.adminLogin(passcode.trim()); setAuthorized(true); }
    catch (error) { setAuthError(error instanceof Error ? error.message : "Invalid passcode"); }
    finally { setAuthLoading(false); }
  };

  const updateSlot = async (id: string, status: SlotStatus) => {
    try { await parkingApi.updateSlot(id, status); setToast("Slot status updated"); await loadAll(true); }
    catch (error) { setToast(error instanceof Error ? error.message : "Unable to update"); }
  };
  const deleteSlot = async (id: string) => {
    try { await parkingApi.deleteSlot(id); setToast("Slot removed"); await loadAll(true); }
    catch (error) { setToast(error instanceof Error ? error.message : "Unable to remove"); }
  };
  const addSlot = async (body: object) => {
    try { await parkingApi.createSlot(body); setShowSlotForm(false); setToast("Slot added"); await loadAll(true); }
    catch (error) { setToast(error instanceof Error ? error.message : "Unable to add slot"); }
  };
  const addZone = async (body: object) => {
    try { await parkingApi.createZone(body); setShowZoneForm(false); setToast("Zone added"); await loadAll(true); }
    catch (error) { setToast(error instanceof Error ? error.message : "Unable to add zone"); }
  };

  if (!authorized) {
    return <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.gateWrap}>
        <Pressable testID="admin-gate-back" onPress={() => router.back()} style={styles.gateBack}><MaterialCommunityIcons name="arrow-left" size={24} color={COLORS.ink} /></Pressable>
        <Animated.View entering={FadeInDown.duration(450)} style={styles.gateCard}>
          <View style={styles.gateBadge}><MaterialCommunityIcons name="shield-lock-outline" size={34} color={COLORS.white} /></View>
          <Text style={styles.gateTitle}>Admin access</Text>
          <Text style={styles.gateBody}>This dashboard is for authorized campus operators. Enter the admin passcode to continue.</Text>
          <TextInput testID="admin-passcode-input" value={passcode} onChangeText={(t) => { setPasscode(t); setAuthError(""); }} placeholder="Enter admin passcode" placeholderTextColor={COLORS.muted} autoCapitalize="characters" autoCorrect={false} secureTextEntry style={styles.gateInput} onSubmitEditing={login} returnKeyType="go" />
          {authError ? <View style={styles.gateErrorRow}><MaterialCommunityIcons name="alert-circle-outline" size={16} color={COLORS.red} /><Text style={styles.gateError}>{authError}</Text></View> : null}
          <Pressable testID="admin-login-button" disabled={authLoading} onPress={login} style={({ pressed }) => [styles.gateButton, pressed && styles.pressed, authLoading && styles.disabled]}>{authLoading ? <ActivityIndicator color={COLORS.white} /> : <><Text style={styles.gateButtonText}>Unlock dashboard</Text><MaterialCommunityIcons name="lock-open-variant-outline" size={19} color={COLORS.white} /></>}</Pressable>
          <View style={styles.gateHint}><MaterialCommunityIcons name="information-outline" size={16} color={COLORS.primary} /><Text style={styles.gateHintText}>Demo passcode: PARK-ADMIN</Text></View>
        </Animated.View>
      </KeyboardAvoidingView>
    </SafeAreaView>;
  }

  return <SafeAreaView style={styles.safe} edges={["top"]}>
    <View style={styles.headerBar}>
      <Pressable testID="admin-back-button" onPress={() => router.back()} style={styles.headerBack}><MaterialCommunityIcons name="arrow-left" size={24} color={COLORS.ink} /></Pressable>
      <View style={{ flex: 1 }}><Text style={styles.headerTitle}>Admin dashboard</Text><Text style={styles.headerSub}>ParkPulse operations</Text></View>
      <Pressable testID="admin-logout-button" onPress={() => { setAuthorized(false); setPasscode(""); }} style={styles.logoutBtn}><MaterialCommunityIcons name="logout" size={20} color={COLORS.primary} /></Pressable>
    </View>

    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabStrip} contentContainerStyle={styles.tabStripInner}>
      {SECTIONS.map((s) => <Pressable key={s.key} testID={`admin-tab-${s.key}`} onPress={() => setSection(s.key)} style={[styles.segChip, section === s.key && styles.segChipActive]}><MaterialCommunityIcons name={s.icon} size={16} color={section === s.key ? COLORS.white : COLORS.muted} /><Text style={[styles.segChipText, section === s.key && styles.segChipTextActive]}>{s.label}</Text></Pressable>)}
    </ScrollView>

    {loading && !stats ? <View style={styles.loading}><ActivityIndicator size="large" color={COLORS.primary} /></View> :
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 90 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadAll(true); }} tintColor={COLORS.primary} />}>
        {section === "overview" && <OverviewSection stats={stats} slots={slots} reservations={reservations} />}
        {section === "slots" && <SlotsSection slots={slots} onUpdate={updateSlot} onDelete={deleteSlot} onAdd={() => setShowSlotForm(true)} />}
        {section === "reservations" && <ReservationsSection reservations={reservations} />}
        {section === "zones" && <ZonesSection zones={zones} slots={slots} onAdd={() => setShowZoneForm(true)} />}
      </ScrollView>}

    {toast ? <View style={[styles.toast, { top: insets.top + 8 }]}><MaterialCommunityIcons name="check-circle" size={18} color={COLORS.green} /><Text style={styles.toastText}>{toast}</Text></View> : null}
    <SlotFormModal visible={showSlotForm} zones={zones} onClose={() => setShowSlotForm(false)} onSubmit={addSlot} />
    <ZoneFormModal visible={showZoneForm} onClose={() => setShowZoneForm(false)} onSubmit={addZone} />
  </SafeAreaView>;
}

function OverviewSection({ stats, slots, reservations }: { stats: AdminStats | null; slots: Slot[]; reservations: Booking[] }) {
  const total = stats?.total_slots ?? slots.length;
  const available = stats?.available_slots ?? slots.filter((s) => s.status === "available").length;
  const occupied = stats?.occupied_slots ?? slots.filter((s) => s.status === "occupied").length;
  const booked = stats?.booked_slots ?? slots.filter((s) => s.status === "reserved").length;
  const cards = [
    { value: total, label: "Total spaces", icon: "parking" as const, color: COLORS.primary },
    { value: available, label: "Available", icon: "check-circle-outline" as const, color: COLORS.green },
    { value: occupied, label: "Occupied", icon: "car-multiple" as const, color: COLORS.red },
    { value: booked, label: "Booked", icon: "ticket-confirmation-outline" as const, color: COLORS.yellow },
  ];
  const occupancy = total ? Math.round(((occupied + booked) / total) * 100) : 0;
  const recent = reservations.slice(0, 5);
  return <View style={{ gap: 16 }}>
    <LinearGradient colors={[COLORS.navy, "#0757C9"]} style={styles.banner}>
      <View style={{ flex: 1 }}><Text style={styles.bannerEyebrow}>LIVE OCCUPANCY</Text><Text style={styles.bannerValue}>{occupancy}%</Text><Text style={styles.bannerBody}>{available} of {total} spaces open right now</Text></View>
      <View style={styles.bannerCircle}><MaterialCommunityIcons name="office-building-marker-outline" size={34} color="#BBD7FF" /></View>
    </LinearGradient>
    <View style={styles.statGrid}>{cards.map((c) => <View key={c.label} testID={`stat-${c.label}`} style={styles.statCard}><MaterialCommunityIcons name={c.icon} size={20} color={c.color} /><Text style={styles.statValue}>{c.value}</Text><Text style={styles.statLabel}>{c.label}</Text></View>)}</View>
    <View style={styles.miniRow}>
      <View style={styles.miniCard}><Text style={styles.miniValue}>{stats?.active_reservations ?? 0}</Text><Text style={styles.miniLabel}>Active reservations</Text></View>
      <View style={styles.miniCard}><Text style={styles.miniValue}>{stats?.completed_bookings ?? 0}</Text><Text style={styles.miniLabel}>Checked in</Text></View>
      <View style={styles.miniCard}><Text style={styles.miniValue}>{stats?.expired_bookings ?? 0}</Text><Text style={styles.miniLabel}>Auto-expired</Text></View>
    </View>
    <Text style={styles.sectionTitle}>Recent reservations</Text>
    {recent.length ? recent.map((b) => <ReservationRow key={b.id} booking={b} />) : <EmptyBlock icon="ticket-outline" text="No reservations yet." />}
  </View>;
}

function SlotsSection({ slots, onUpdate, onDelete, onAdd }: { slots: Slot[]; onUpdate: (id: string, s: SlotStatus) => void; onDelete: (id: string) => void; onAdd: () => void }) {
  return <View style={{ gap: 10 }}>
    <View style={styles.sectionHead}><Text style={styles.sectionTitle}>Manage slots ({slots.length})</Text><Pressable testID="add-slot-button" onPress={onAdd} style={styles.addBtn}><MaterialCommunityIcons name="plus" size={16} color={COLORS.white} /><Text style={styles.addBtnText}>Add</Text></Pressable></View>
    {slots.map((slot) => <View key={slot.id} testID={`admin-slot-${slot.id}`} style={styles.slotCard}>
      <View style={styles.slotTop}>
        <View style={[styles.slotDot, { backgroundColor: statusColor(slot.status) }]} />
        <View style={{ flex: 1 }}><Text style={styles.slotName}>{slot.label} <Text style={styles.slotZone}>{slot.zone} · {slot.floor}</Text></Text><Text style={styles.slotCat}>{slot.category} · {statusShort(slot.status)}</Text></View>
        <Pressable testID={`delete-slot-${slot.id}`} onPress={() => onDelete(slot.id)} style={styles.deleteBtn}><MaterialCommunityIcons name="trash-can-outline" size={18} color={COLORS.red} /></Pressable>
      </View>
      <View style={styles.statusRow}>{(["available", "soon", "occupied"] as SlotStatus[]).map((st) => <Pressable key={st} testID={`set-${slot.id}-${st}`} onPress={() => onUpdate(slot.id, st)} style={[styles.statusBtn, slot.status === st && { backgroundColor: statusColor(st), borderColor: statusColor(st) }]}><Text style={[styles.statusBtnText, slot.status === st && { color: COLORS.white }]}>{statusShort(st)}</Text></Pressable>)}</View>
    </View>)}
  </View>;
}

function ReservationsSection({ reservations }: { reservations: Booking[] }) {
  return <View style={{ gap: 10 }}>
    <Text style={styles.sectionTitle}>All reservations ({reservations.length})</Text>
    {reservations.length ? reservations.map((b) => <ReservationRow key={b.id} booking={b} detailed />) : <EmptyBlock icon="ticket-outline" text="No reservations recorded yet." />}
  </View>;
}

function ReservationRow({ booking, detailed }: { booking: Booking; detailed?: boolean }) {
  const map: Record<Booking["status"], { c: string; bg: string; label: string }> = {
    active: { c: COLORS.primary, bg: "#DBEAFE", label: "Active" },
    arrived: { c: "#15803D", bg: "#DCFCE7", label: "Checked in" },
    cancelled: { c: COLORS.muted, bg: "#F1F5F9", label: "Cancelled" },
    expired: { c: COLORS.red, bg: "#FEF2F2", label: "Expired" },
  };
  const s = map[booking.status];
  return <View style={styles.resRow}>
    <View style={styles.resIcon}><MaterialCommunityIcons name="car-outline" size={20} color={COLORS.primary} /></View>
    <View style={{ flex: 1 }}>
      <Text style={styles.slotName}>{booking.slot_label} · {booking.zone}</Text>
      <Text style={styles.slotCat}>{booking.user_name} · {booking.vehicle_number}</Text>
      {detailed ? <Text style={styles.resMeta}>{booking.access_type} · deadline {formatTime(booking.arrival_deadline)}</Text> : null}
    </View>
    <View style={[styles.pill, { backgroundColor: s.bg }]}><Text style={[styles.pillText, { color: s.c }]}>{s.label}</Text></View>
  </View>;
}

function ZonesSection({ zones, slots, onAdd }: { zones: Zone[]; slots: Slot[]; onAdd: () => void }) {
  return <View style={{ gap: 10 }}>
    <View style={styles.sectionHead}><Text style={styles.sectionTitle}>Parking zones ({zones.length})</Text><Pressable testID="add-zone-button" onPress={onAdd} style={styles.addBtn}><MaterialCommunityIcons name="plus" size={16} color={COLORS.white} /><Text style={styles.addBtnText}>Add</Text></Pressable></View>
    {zones.map((z) => {
      const zoneSlots = slots.filter((s) => s.zone === z.name);
      const open = zoneSlots.filter((s) => s.status === "available").length;
      return <View key={z.id} testID={`admin-zone-${z.id}`} style={styles.zoneCard}>
        <View style={styles.zoneIcon}><MaterialCommunityIcons name="map-marker-radius-outline" size={22} color={COLORS.primary} /></View>
        <View style={{ flex: 1 }}><Text style={styles.slotName}>{z.name}</Text><Text style={styles.slotCat}>{z.levels} level(s) · {z.total_slots} capacity</Text></View>
        <View style={styles.zoneStat}><Text style={styles.zoneStatValue}>{zoneSlots.length ? `${open}/${zoneSlots.length}` : "—"}</Text><Text style={styles.zoneStatLabel}>open</Text></View>
      </View>;
    })}
  </View>;
}

function EmptyBlock({ icon, text }: { icon: keyof typeof MaterialCommunityIcons.glyphMap; text: string }) { return <View style={styles.empty}><MaterialCommunityIcons name={icon} size={30} color={COLORS.primary} /><Text style={styles.emptyText}>{text}</Text></View>; }

function SlotFormModal({ visible, zones, onClose, onSubmit }: { visible: boolean; zones: Zone[]; onClose: () => void; onSubmit: (body: object) => void }) {
  const [label, setLabel] = useState(""); const [zone, setZone] = useState(""); const [category, setCategory] = useState("Standard"); const [busy, setBusy] = useState(false);
  const zoneName = zone || zones[0]?.name || "North Garage";
  const submit = async () => { if (!label.trim()) { return; } setBusy(true); await onSubmit({ label: label.trim().toUpperCase(), zone: zoneName, category }); setBusy(false); setLabel(""); };
  return <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.modalWrap}>
      <Pressable style={styles.scrim} onPress={onClose} />
      <View style={styles.sheet}>
        <View style={styles.handle} />
        <Text style={styles.sheetTitle}>Add parking slot</Text>
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Text style={styles.formLabel}>Slot label</Text>
          <TextInput testID="slot-label-input" value={label} onChangeText={setLabel} placeholder="e.g. N25" autoCapitalize="characters" placeholderTextColor={COLORS.muted} style={styles.input} />
          <Text style={styles.formLabel}>Zone</Text>
          <View style={styles.chipWrap}>{(zones.length ? zones.map((z) => z.name) : ["North Garage", "East Wing", "Visitor Plaza"]).map((z) => <Pressable key={z} testID={`slot-zone-${z}`} onPress={() => setZone(z)} style={[styles.pickChip, zoneName === z && styles.pickChipActive]}><Text style={[styles.pickChipText, zoneName === z && styles.pickChipTextActive]}>{z}</Text></Pressable>)}</View>
          <Text style={styles.formLabel}>Category</Text>
          <View style={styles.chipWrap}>{["Standard", "Faculty", "EV", "Accessible", "Visitor"].map((c) => <Pressable key={c} testID={`slot-cat-${c}`} onPress={() => setCategory(c)} style={[styles.pickChip, category === c && styles.pickChipActive]}><Text style={[styles.pickChipText, category === c && styles.pickChipTextActive]}>{c}</Text></Pressable>)}</View>
          <Pressable testID="submit-slot-button" disabled={busy} onPress={submit} style={({ pressed }) => [styles.confirm, pressed && styles.pressed, busy && styles.disabled]}>{busy ? <ActivityIndicator color={COLORS.white} /> : <Text style={styles.confirmText}>Add slot</Text>}</Pressable>
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  </Modal>;
}

function ZoneFormModal({ visible, onClose, onSubmit }: { visible: boolean; onClose: () => void; onSubmit: (body: object) => void }) {
  const [name, setName] = useState(""); const [shortName, setShortName] = useState(""); const [capacity, setCapacity] = useState("20"); const [busy, setBusy] = useState(false);
  const submit = async () => { if (!name.trim()) { return; } setBusy(true); await onSubmit({ name: name.trim(), short_name: (shortName.trim() || name.trim().split(" ")[0]), levels: 1, total_slots: Number(capacity) || 20 }); setBusy(false); setName(""); setShortName(""); };
  return <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.modalWrap}>
      <Pressable style={styles.scrim} onPress={onClose} />
      <View style={styles.sheet}>
        <View style={styles.handle} />
        <Text style={styles.sheetTitle}>Add parking zone</Text>
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Text style={styles.formLabel}>Zone name</Text>
          <TextInput testID="zone-name-input" value={name} onChangeText={setName} placeholder="e.g. South Lot" placeholderTextColor={COLORS.muted} style={styles.input} />
          <Text style={styles.formLabel}>Short name</Text>
          <TextInput testID="zone-short-input" value={shortName} onChangeText={setShortName} placeholder="e.g. South" placeholderTextColor={COLORS.muted} style={styles.input} />
          <Text style={styles.formLabel}>Capacity</Text>
          <TextInput testID="zone-capacity-input" value={capacity} onChangeText={setCapacity} keyboardType="number-pad" placeholder="20" placeholderTextColor={COLORS.muted} style={styles.input} />
          <Pressable testID="submit-zone-button" disabled={busy} onPress={submit} style={({ pressed }) => [styles.confirm, pressed && styles.pressed, busy && styles.disabled]}>{busy ? <ActivityIndicator color={COLORS.white} /> : <Text style={styles.confirmText}>Add zone</Text>}</Pressable>
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  </Modal>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  loading: { flex: 1, alignItems: "center", justifyContent: "center", paddingTop: 80 },
  gateWrap: { flex: 1, paddingHorizontal: 24, justifyContent: "center" },
  gateBack: { position: "absolute", top: 12, left: 16, width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  gateCard: { backgroundColor: COLORS.white, borderRadius: 24, padding: 26, borderWidth: 1, borderColor: COLORS.line, alignItems: "center" },
  gateBadge: { width: 72, height: 72, borderRadius: 24, backgroundColor: COLORS.navy, alignItems: "center", justifyContent: "center", marginBottom: 18 },
  gateTitle: { color: COLORS.ink, fontSize: 24, fontWeight: "800", letterSpacing: -0.4 },
  gateBody: { color: COLORS.muted, fontSize: 13, textAlign: "center", marginTop: 8, lineHeight: 20 },
  gateInput: { width: "100%", height: 52, borderRadius: 14, borderWidth: 1, borderColor: COLORS.line, paddingHorizontal: 16, marginTop: 22, color: COLORS.ink, fontSize: 15, backgroundColor: "#FCFDFE", letterSpacing: 1 },
  gateErrorRow: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", marginTop: 10 },
  gateError: { color: COLORS.red, fontSize: 12, fontWeight: "600" },
  gateButton: { width: "100%", height: 52, borderRadius: 14, backgroundColor: COLORS.primary, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 8, marginTop: 18 },
  gateButtonText: { color: COLORS.white, fontSize: 15, fontWeight: "800" },
  gateHint: { flexDirection: "row", alignItems: "center", gap: 7, marginTop: 18, backgroundColor: "#EFF6FF", paddingHorizontal: 14, paddingVertical: 9, borderRadius: 10 },
  gateHintText: { color: COLORS.primary, fontSize: 12, fontWeight: "700" },
  headerBar: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 12, gap: 8, borderBottomWidth: 1, borderBottomColor: COLORS.line, backgroundColor: COLORS.white },
  headerBack: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  headerTitle: { color: COLORS.ink, fontSize: 19, fontWeight: "800", letterSpacing: -0.3 },
  headerSub: { color: COLORS.muted, fontSize: 12, marginTop: 2 },
  logoutBtn: { width: 40, height: 40, borderRadius: 12, backgroundColor: "#EFF6FF", alignItems: "center", justifyContent: "center" },
  tabStrip: { flexGrow: 0, backgroundColor: COLORS.white, borderBottomWidth: 1, borderBottomColor: COLORS.line },
  tabStripInner: { gap: 8, paddingHorizontal: 16, paddingVertical: 12 },
  segChip: { flexShrink: 0, height: 38, paddingHorizontal: 14, borderRadius: 19, borderWidth: 1, borderColor: COLORS.line, backgroundColor: COLORS.white, flexDirection: "row", alignItems: "center", gap: 6 },
  segChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  segChipText: { color: COLORS.muted, fontSize: 13, fontWeight: "700" },
  segChipTextActive: { color: COLORS.white },
  banner: { borderRadius: 20, padding: 20, flexDirection: "row", alignItems: "center", overflow: "hidden" },
  bannerEyebrow: { color: "#A8C9FF", fontSize: 11, fontWeight: "800", letterSpacing: 1.4 },
  bannerValue: { color: COLORS.white, fontSize: 40, fontWeight: "800", marginTop: 4, letterSpacing: -1 },
  bannerBody: { color: "#C9DCFF", fontSize: 13, marginTop: 2 },
  bannerCircle: { width: 72, height: 72, borderRadius: 36, backgroundColor: "rgba(255,255,255,0.14)", alignItems: "center", justifyContent: "center" },
  statGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  statCard: { width: "47.6%", flexGrow: 1, backgroundColor: COLORS.white, borderRadius: 16, padding: 15, borderWidth: 1, borderColor: COLORS.line },
  statValue: { color: COLORS.ink, fontSize: 26, fontWeight: "800", marginTop: 10 },
  statLabel: { color: COLORS.muted, fontSize: 12, marginTop: 2 },
  miniRow: { flexDirection: "row", gap: 10 },
  miniCard: { flex: 1, backgroundColor: COLORS.white, borderRadius: 14, padding: 12, borderWidth: 1, borderColor: COLORS.line, alignItems: "center" },
  miniValue: { color: COLORS.primary, fontSize: 20, fontWeight: "800" },
  miniLabel: { color: COLORS.muted, fontSize: 10, marginTop: 4, textAlign: "center" },
  sectionTitle: { color: COLORS.ink, fontSize: 17, fontWeight: "800", letterSpacing: -0.2 },
  sectionHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  addBtn: { flexDirection: "row", alignItems: "center", gap: 4, height: 34, paddingHorizontal: 12, borderRadius: 10, backgroundColor: COLORS.primary },
  addBtnText: { color: COLORS.white, fontSize: 13, fontWeight: "800" },
  slotCard: { backgroundColor: COLORS.white, borderRadius: 15, padding: 14, borderWidth: 1, borderColor: COLORS.line },
  slotTop: { flexDirection: "row", alignItems: "center", gap: 10 },
  slotDot: { width: 11, height: 11, borderRadius: 6 },
  slotName: { color: COLORS.ink, fontSize: 14, fontWeight: "800" },
  slotZone: { color: COLORS.muted, fontWeight: "500", fontSize: 12 },
  slotCat: { color: COLORS.muted, fontSize: 12, marginTop: 4 },
  deleteBtn: { width: 36, height: 36, borderRadius: 10, backgroundColor: "#FEF2F2", alignItems: "center", justifyContent: "center" },
  statusRow: { flexDirection: "row", gap: 8, marginTop: 12 },
  statusBtn: { flex: 1, height: 34, borderRadius: 9, borderWidth: 1, borderColor: COLORS.line, alignItems: "center", justifyContent: "center" },
  statusBtnText: { color: COLORS.muted, fontSize: 12, fontWeight: "800" },
  resRow: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: COLORS.white, borderRadius: 14, padding: 13, borderWidth: 1, borderColor: COLORS.line },
  resIcon: { width: 42, height: 42, borderRadius: 12, backgroundColor: "#EFF6FF", alignItems: "center", justifyContent: "center" },
  resMeta: { color: COLORS.muted, fontSize: 11, marginTop: 3 },
  pill: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 8 },
  pillText: { fontSize: 10, fontWeight: "800" },
  zoneCard: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: COLORS.white, borderRadius: 15, padding: 14, borderWidth: 1, borderColor: COLORS.line },
  zoneIcon: { width: 44, height: 44, borderRadius: 13, backgroundColor: "#EFF6FF", alignItems: "center", justifyContent: "center" },
  zoneStat: { alignItems: "center" },
  zoneStatValue: { color: COLORS.ink, fontSize: 16, fontWeight: "800" },
  zoneStatLabel: { color: COLORS.muted, fontSize: 10, marginTop: 2 },
  empty: { alignItems: "center", paddingVertical: 40, gap: 12, backgroundColor: COLORS.white, borderRadius: 16, borderWidth: 1, borderColor: COLORS.line },
  emptyText: { color: COLORS.muted, fontSize: 13 },
  pressed: { opacity: 0.72 },
  disabled: { opacity: 0.6 },
  toast: { position: "absolute", left: 20, right: 20, backgroundColor: COLORS.white, borderRadius: 13, padding: 13, flexDirection: "row", gap: 8, alignItems: "center", borderWidth: 1, borderColor: COLORS.line, shadowColor: "#000", shadowOpacity: 0.12, shadowRadius: 10, elevation: 4 },
  toastText: { flex: 1, color: COLORS.ink, fontSize: 13, fontWeight: "700" },
  modalWrap: { flex: 1, justifyContent: "flex-end" },
  scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(15,23,42,0.45)" },
  sheet: { backgroundColor: COLORS.white, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 24, maxHeight: "86%" },
  handle: { width: 42, height: 4, borderRadius: 2, backgroundColor: COLORS.line, alignSelf: "center", marginBottom: 16 },
  sheetTitle: { color: COLORS.ink, fontSize: 20, fontWeight: "800", marginBottom: 8 },
  formLabel: { color: COLORS.ink, fontSize: 13, fontWeight: "800", marginTop: 14, marginBottom: 9 },
  input: { height: 48, borderRadius: 12, borderWidth: 1, borderColor: COLORS.line, paddingHorizontal: 14, color: COLORS.ink, fontSize: 14, backgroundColor: "#FCFDFE" },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  pickChip: { paddingHorizontal: 14, height: 38, borderRadius: 10, borderWidth: 1, borderColor: COLORS.line, alignItems: "center", justifyContent: "center" },
  pickChipActive: { backgroundColor: "#EFF6FF", borderColor: COLORS.primary },
  pickChipText: { color: COLORS.muted, fontSize: 12, fontWeight: "700" },
  pickChipTextActive: { color: COLORS.primary },
  confirm: { height: 52, borderRadius: 14, backgroundColor: COLORS.primary, alignItems: "center", justifyContent: "center", marginTop: 22 },
  confirmText: { color: COLORS.white, fontSize: 15, fontWeight: "800" },
});
