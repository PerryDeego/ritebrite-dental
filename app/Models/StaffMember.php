<?php

namespace App\Models;

use App\Enums\Specialisation;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\DB;

class StaffMember extends Model
{
    use HasFactory;

    protected $primaryKey = 'emp_number';

    public $incrementing = false;

    protected $keyType = 'string';

    protected $appends = ['full_name'];

    protected $fillable = [
        'user_id',
        'amount',
        'first_name',
        'last_name',
        'contact_number',
        'email',
        'specialisation',
        'is_active',
    ];

    protected $casts = [
        'specialisation' => Specialisation::class,
        'is_active' => 'boolean',
    ];

    protected static function booted(): void
    {
        parent::booted();

        static::creating(function (StaffMember $staff) {
            $maxSeq = DB::table('staff_members')->lockForUpdate()->max('emp_seq') ?? 0;
            $staff->emp_seq = $maxSeq + 1;
            $staff->emp_number = 'EMP-'.(100 + $staff->emp_seq);
        });
    }

    public function getFullNameAttribute(): string
    {
        return "{$this->first_name} {$this->last_name}";
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id', 'id');
    }

    public function appointments(): HasMany
    {
        return $this->hasMany(Appointment::class, 'staff_emp_number', 'emp_number');
    }

    public function transactions(): HasMany
    {
        return $this->hasMany(Transaction::class, 'staff_emp_number', 'emp_number');
    }

    public function isSlotAvailable(string $scheduledAt): bool
    {
        return ! $this->appointments()
            ->where('scheduled_at', $scheduledAt)
            ->whereNotIn('status', ['cancelled', 'completed'])
            ->exists();
    }
}
