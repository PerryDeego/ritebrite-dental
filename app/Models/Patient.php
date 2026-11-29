<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\HasApiTokens;

class Patient extends Authenticatable
{
    use HasApiTokens, HasFactory, Notifiable;

    protected $primaryKey = 'reg_number';

    public $incrementing = false;

    protected $keyType = 'string';

    protected $appends = ['full_name'];

    protected $fillable = [
        'first_name',
        'last_name',
        'email',
        'phone_number',
        'date_of_birth',
        'gender',
        'address',
        'city',
        'state',
        'zip_code',
        'allergies',
        'password',
        'last_treatment',
        'last_appt_date',
        'next_appt_date',
        'card_balance',
        'outstanding_balance',
    ];

    protected $hidden = [
        'password',
        'remember_token',
    ];

    protected $casts = [
        'password' => 'hashed',
        'date_of_birth' => 'date',
        'last_appt_date' => 'date',
        'next_appt_date' => 'date',
        'card_balance' => 'decimal:2',
        'outstanding_balance' => 'decimal:2',
    ];

    protected static function booted(): void
    {
        static::creating(function (Patient $patient) {
            $maxSeq = DB::table('patients')->lockForUpdate()->max('reg_seq') ?? 0;
            $patient->reg_seq = $maxSeq + 1;
            $patient->reg_number = 'PT-'.(10000 + $patient->reg_seq);

            if (is_null($patient->card_balance)) {
                $config = HrSystemConfig::first();
                $patient->card_balance = $config ? $config->card_max_limit : 15000.00;
            }
        });
    }

    public function getFullNameAttribute(): string
    {
        return trim("{$this->first_name} {$this->last_name}");
    }

    public function appointments(): HasMany
    {
        return $this->hasMany(Appointment::class, 'patient_reg_number', 'reg_number');
    }

    public function transactions(): HasMany
    {
        return $this->hasMany(Transaction::class, 'patient_reg_number', 'reg_number');
    }

    public function toothRecords(): HasMany
    {
        return $this->hasMany(ToothRecord::class, 'patient_reg_number', 'reg_number');
    }

    public function clinicalNotes(): HasMany
    {
        return $this->hasMany(ClinicalNote::class, 'patient_reg_number', 'reg_number');
    }

    public function documents(): HasMany
    {
        return $this->hasMany(PatientDocument::class, 'patient_reg_number', 'reg_number');
    }

    public function intakeForms(): HasMany
    {
        return $this->hasMany(PatientIntakeForm::class, 'patient_reg_number', 'reg_number');
    }

    public function signedDocuments(): HasMany
    {
        return $this->hasMany(SignedDocument::class, 'patient_reg_number', 'reg_number');
    }

    public function installmentPlans(): HasMany
    {
        return $this->hasMany(InstallmentPlan::class, 'patient_reg_number', 'reg_number');
    }

    public function treatmentPlans(): HasMany
    {
        return $this->hasMany(TreatmentPlan::class, 'patient_reg_number', 'reg_number');
    }

    public function postOperativeInstructions(): HasMany
    {
        return $this->hasMany(PostOperativeInstruction::class, 'patient_reg_number', 'reg_number');
    }

    public function labCases(): HasMany
    {
        return $this->hasMany(LabCase::class, 'patient_reg_number', 'reg_number');
    }

    public function scopeNeedsNotification(Builder $query, int $inactiveDays = 180): Builder
    {
        $cutoffDate = now()->subDays($inactiveDays)->toDateString();

        return $query->where(function (Builder $q) use ($cutoffDate) {
            $q->where('outstanding_balance', '>', 0)
                ->orWhere('last_appt_date', '<', $cutoffDate);
        });
    }
}
