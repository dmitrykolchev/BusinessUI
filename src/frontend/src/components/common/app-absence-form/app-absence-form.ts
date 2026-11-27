import { LitElement, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { store } from '../../../state/store';
import { AbsenceStatus, AbsenceType, EmployeeAbsence } from '../../../types';
import { getTranslation } from '../../../i18n';
import {
  eachDateInRange,
  formatYmd,
  getDayNormHours,
  getEmployeeSchedule,
  resolveProductionCalendar,
} from '../../../domain/capacity';
import { eventValue } from '../event-value';
import { iconClock, iconInfo } from '../icons';
import '../app-modal/app-modal';
import '../app-form-grid/app-form-grid';
import '../app-select/app-select';
import '../app-date-input/app-date-input';
import '../app-input/app-input';
import '../app-textarea/app-textarea';
import '../app-switch/app-switch';
import '../app-button/app-button';
import styles from './app-absence-form.css';

export interface AbsenceFormSavedDetail {
  absence: EmployeeAbsence;
}

/**
 * Canonical create/edit modal form for employee absences (vacation, sick leave, day off,
 * business trip, unpaid, study). Calculates real working-day and hour impact against
 * the employee's personal schedule and active production calendar.
 */
@customElement('app-absence-form')
export class AppAbsenceForm extends LitElement {
  @property({ type: Boolean, reflect: true }) open: boolean = false;
  @property({ type: Object, attribute: false }) absence: EmployeeAbsence | null = null;
  @property({ type: String }) presetUserId: string = '';
  @property({ type: String }) presetStartDate: string = '';
  @property({ type: String }) presetEndDate: string = '';

  @state() private currentLang = store.customization.language;
  @state() private fUserId = '';
  @state() private fType: AbsenceType = 'vacation';
  @state() private fStatus: AbsenceStatus = 'planned';
  @state() private fStartDate = '';
  @state() private fEndDate = '';
  @state() private fHoursPerDay = '';
  @state() private fSubstituteUserId = '';
  @state() private fReason = '';
  @state() private fReducesCapacity = true;
  @state() private formError = '';

  private unsubscribe?: () => void;

  static styles = styles;

  connectedCallback() {
    super.connectedCallback();
    this.currentLang = store.customization.language;
    this.unsubscribe = store.subscribe(() => {
      this.currentLang = store.customization.language;
    });
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this.unsubscribe) this.unsubscribe();
  }

  protected willUpdate(changed: Map<PropertyKey, unknown>) {
    if (changed.has('open') && this.open) {
      this.initFields();
    }
  }

  protected updated(changed: Map<PropertyKey, unknown>) {
    if (changed.has('open') && !this.open) {
      this.dispatchEvent(new CustomEvent('close', { bubbles: true, composed: true }));
    }
  }

  private closeModal() {
    this.open = false;
  }

  private initFields() {
    const today = formatYmd(new Date());
    if (this.absence) {
      const ab = this.absence;
      this.fUserId = ab.userId;
      this.fType = ab.type;
      this.fStatus = ab.status;
      this.fStartDate = ab.startDate;
      this.fEndDate = ab.endDate;
      this.fHoursPerDay = typeof ab.hoursPerDay === 'number' && ab.hoursPerDay > 0 ? String(ab.hoursPerDay) : '';
      this.fSubstituteUserId = ab.substituteUserId || '';
      this.fReason = ab.reason || '';
      this.fReducesCapacity =
        typeof ab.reducesCapacity === 'boolean' ? ab.reducesCapacity : ab.type !== 'business_trip';
    } else {
      const fallbackUserId = this.presetUserId || store.currentUserId || store.users[0]?.id || '';
      const start = this.presetStartDate || today;
      const end = this.presetEndDate && this.presetEndDate >= start ? this.presetEndDate : start;
      this.fUserId = fallbackUserId;
      this.fType = 'vacation';
      this.fStatus = 'planned';
      this.fStartDate = start;
      this.fEndDate = end;
      this.fHoursPerDay = '';
      this.fSubstituteUserId = '';
      this.fReason = '';
      this.fReducesCapacity = true;
    }
    this.formError = '';
  }

  private computeImpactPreview(): { workDays: number; hours: number } {
    if (!this.fReducesCapacity || !this.fStartDate || !this.fEndDate || this.fEndDate < this.fStartDate) {
      return { workDays: 0, hours: 0 };
    }
    const user = store.users.find((u) => u.id === this.fUserId);
    const cal = resolveProductionCalendar(
      user,
      store.productionCalendars,
      store.customization.productionCalendarId
    );
    const partialHours = this.fHoursPerDay.trim() ? Number(this.fHoursPerDay.replace(',', '.')) : NaN;
    const dates = eachDateInRange(this.fStartDate, this.fEndDate);
    let workDays = 0;
    let totalHours = 0;
    for (const dateStr of dates) {
      const info = getDayNormHours(user, dateStr, cal);
      if (!info.isWorkDay || info.normHours <= 0) continue;
      workDays += 1;
      const deduct =
        Number.isFinite(partialHours) && partialHours > 0
          ? Math.min(info.normHours, partialHours)
          : info.normHours;
      totalHours += deduct;
    }
    return {
      workDays,
      hours: Math.round(totalHours * 10) / 10,
    };
  }

  private handleSave() {
    const t = getTranslation(this.currentLang);
    if (!this.fUserId || !this.fStartDate || !this.fEndDate) {
      this.formError = t.common.required;
      return;
    }
    if (this.fEndDate < this.fStartDate) {
      this.formError = t.absences.validationDateOrder;
      return;
    }
    let hoursPerDay: number | undefined;
    if (this.fHoursPerDay.trim()) {
      const parsed = Number(this.fHoursPerDay.trim().replace(',', '.'));
      if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 24) {
        this.formError = t.absences.validationHours;
        return;
      }
      hoursPerDay = Math.round(parsed * 10) / 10;
    }

    const payload: Omit<EmployeeAbsence, 'id' | 'createdAt'> = {
      userId: this.fUserId,
      type: this.fType,
      status: this.fStatus,
      startDate: this.fStartDate,
      endDate: this.fEndDate,
      hoursPerDay,
      reducesCapacity: this.fReducesCapacity,
      substituteUserId: this.fSubstituteUserId && this.fSubstituteUserId !== this.fUserId
        ? this.fSubstituteUserId
        : undefined,
      reason: this.fReason.trim() || undefined,
    };

    let saved: EmployeeAbsence;
    if (this.absence) {
      saved = {
        ...this.absence,
        ...payload,
      };
      store.updateAbsence(saved);
    } else {
      const created = store.addAbsence(payload);
      if (!created) return;
      saved = created;
    }

    this.open = false;
    this.dispatchEvent(
      new CustomEvent<AbsenceFormSavedDetail>('saved', {
        detail: { absence: saved },
        bubbles: true,
        composed: true,
      })
    );
  }

  render() {
    const t = getTranslation(this.currentLang);
    const title = this.absence ? t.absences.modalEditTitle : t.absences.modalCreateTitle;

    const userOptions = store.users.map((u) => {
      const sch = getEmployeeSchedule(u);
      return {
        value: u.id,
        label: `${u.name} (${sch.weeklyNormHours}${t.viewTexts.timeTracking.hoursSuffix})`,
      };
    });

    const typeOptions = (Object.keys(t.absences.types) as AbsenceType[]).map((key) => ({
      value: key,
      label: t.absences.types[key],
    }));

    const statusOptions = (Object.keys(t.absences.statuses) as AbsenceStatus[]).map((key) => ({
      value: key,
      label: t.absences.statuses[key],
    }));

    const substituteOptions = [
      { value: '', label: t.absences.noSubstitute },
      ...store.users
        .filter((u) => u.id !== this.fUserId)
        .map((u) => ({ value: u.id, label: `${u.name} · ${u.role}` })),
    ];

    const preview = this.computeImpactPreview();

    return html`
      <app-modal
        ?open="${this.open}"
        size="lg"
        caption="${title}"
        @close="${() => this.closeModal()}"
      >
        <app-form-grid columns="2">
          <div>
            <app-select
              label="${t.absences.labelEmployee}"
              .value="${this.fUserId}"
              .options="${userOptions}"
              @change="${(e: CustomEvent) => {
                this.fUserId = eventValue(e);
                if (this.fSubstituteUserId === this.fUserId) {
                  this.fSubstituteUserId = '';
                }
              }}"
            ></app-select>
          </div>

          <div>
            <app-select
              label="${t.absences.labelType}"
              .value="${this.fType}"
              .options="${typeOptions}"
              @change="${(e: CustomEvent) => {
                const nextType = eventValue(e) as AbsenceType;
                this.fType = nextType;
                if (!this.absence) {
                  this.fReducesCapacity = nextType !== 'business_trip';
                }
              }}"
            ></app-select>
          </div>

          <div>
            <app-date-input
              label="${t.absences.labelStartDate}"
              .value="${this.fStartDate}"
              @change="${(e: CustomEvent) => {
                this.fStartDate = eventValue(e);
                if (this.fEndDate < this.fStartDate) {
                  this.fEndDate = this.fStartDate;
                }
                this.formError = '';
              }}"
            ></app-date-input>
          </div>

          <div>
            <app-date-input
              label="${t.absences.labelEndDate}"
              .value="${this.fEndDate}"
              @change="${(e: CustomEvent) => {
                this.fEndDate = eventValue(e);
                this.formError = '';
              }}"
            ></app-date-input>
          </div>

          <div>
            <app-select
              label="${t.absences.labelStatus}"
              .value="${this.fStatus}"
              .options="${statusOptions}"
              @change="${(e: CustomEvent) => (this.fStatus = eventValue(e) as AbsenceStatus)}"
            ></app-select>
          </div>

          <div>
            <app-input
              label="${t.absences.labelHoursPerDay}"
              .value="${this.fHoursPerDay}"
              placeholder="${t.absences.hoursPerDayPlaceholder}"
              @input="${(e: CustomEvent) => {
                this.fHoursPerDay = eventValue(e);
                this.formError = '';
              }}"
            ></app-input>
          </div>

          <div>
            <app-select
              label="${t.absences.labelSubstitute}"
              .value="${this.fSubstituteUserId}"
              .options="${substituteOptions}"
              @change="${(e: CustomEvent) => (this.fSubstituteUserId = eventValue(e))}"
            ></app-select>
          </div>

          <div>
            <app-switch
              size="md"
              frame="transparent"
              field-label-style="ghost"
              field-label="${t.absences.labelReducesCapacity}"
              label="${t.absences.labelReducesCapacity}"
              ?checked="${this.fReducesCapacity}"
              @change="${(e: CustomEvent) => {
                this.fReducesCapacity = Boolean((e.detail as { checked?: boolean })?.checked);
              }}"
            ></app-switch>
          </div>

          <div class="col-span-2">
            <div class="capacity-preview ${this.fReducesCapacity && preview.hours > 0 ? 'has-impact' : ''}">
              <span class="capacity-preview-icon">
                ${this.fReducesCapacity ? iconClock(16) : iconInfo(16)}
              </span>
              <span>
                ${this.fReducesCapacity
                  ? t.absences.previewCapacity(preview.workDays, preview.hours)
                  : t.absences.previewZeroImpact}
              </span>
            </div>
          </div>

          <div class="col-span-2">
            <app-textarea
              label="${t.absences.labelReason}"
              .value="${this.fReason}"
              placeholder="${t.absences.reasonPlaceholder}"
              rows="2"
              @input="${(e: CustomEvent) => (this.fReason = eventValue(e))}"
            ></app-textarea>
          </div>

          ${this.formError
            ? html`<div class="col-span-2 form-error-banner">${this.formError}</div>`
            : ''}
        </app-form-grid>

        <div slot="footer">
          <app-button variant="ghost" @click="${() => this.closeModal()}">
            ${t.common.cancel}
          </app-button>
          <app-button variant="primary" @click="${() => this.handleSave()}">
            ${t.common.save}
          </app-button>
        </div>
      </app-modal>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'app-absence-form': AppAbsenceForm;
  }
}
