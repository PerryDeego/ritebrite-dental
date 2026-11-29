<?php

namespace App\Models;

use App\Enums\UserRole;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    use HasApiTokens, HasFactory, Notifiable;

    protected $fillable = [
        'username',
        'name',
        'email',
        'avatar_path',
        'password',
        'role',
        'failed_attempts',
        'is_locked',
    ];

    protected $hidden = [
        'password',
        'remember_token',
    ];

    protected $appends = ['avatar_url'];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'is_locked' => 'boolean',
        ];
    }

    public function staffMember(): HasOne
    {
        return $this->hasOne(StaffMember::class, 'user_id', 'id');
    }

    public function roleModel(): BelongsTo
    {
        return $this->belongsTo(Role::class, 'role', 'slug');
    }

    public function roleEnum(): ?UserRole
    {
        return UserRole::tryFrom((string) $this->role);
    }

    public function hasRole(UserRole|string ...$roles): bool
    {
        $normalized = array_map(
            fn ($r) => $r instanceof UserRole ? $r->value : $r,
            $roles
        );

        return in_array((string) $this->role, $normalized, true);
    }

    public function isClinicalRole(): bool
    {
        if ($role = $this->roleModel) {
            return (bool) $role->is_clinical;
        }

        return (bool) $this->roleEnum()?->isClinical();
    }

    public function recordFailedLogin(): void
    {
        $this->increment('failed_attempts');

        if ($this->failed_attempts >= 3) {
            $this->update(['is_locked' => true]);
        }
    }

    public function resetLoginAttempts(): void
    {
        if ($this->failed_attempts > 0 || $this->is_locked) {
            $this->update([
                'failed_attempts' => 0,
                'is_locked' => false,
            ]);
        }
    }

    public function getAvatarUrlAttribute(): ?string
    {
        return $this->avatar_path
            ? asset('storage/'.$this->avatar_path)
            : null;
    }
}
