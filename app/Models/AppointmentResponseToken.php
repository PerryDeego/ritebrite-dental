<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

class AppointmentResponseToken extends Model
{
    use HasFactory;

    protected $fillable = [
        'appointment_id',
        'token_hash',
        'expires_at',
        'used_at',
    ];

    protected $casts = [
        'expires_at' => 'datetime',
        'used_at' => 'datetime',
    ];

    public function appointment(): BelongsTo
    {
        return $this->belongsTo(Appointment::class);
    }

    /**
     * Issue a fresh single-use response token and return its plain value once.
     */
    public static function issueFor(Appointment $appointment, int $days = 7): string
    {
        $token = Str::random(48);

        self::create([
            'appointment_id' => $appointment->id,
            'token_hash' => hash('sha256', $token),
            'expires_at' => now()->addDays($days),
        ]);

        return $token;
    }

    public static function resolve(string $token): ?self
    {
        return self::where('token_hash', hash('sha256', $token))
            ->whereNull('used_at')
            ->where('expires_at', '>', now())
            ->first();
    }
}
