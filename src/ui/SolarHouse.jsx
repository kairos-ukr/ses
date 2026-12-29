// =====================================================================
//  K-CORE · Малюнок будинку з панелями — для екрана входу
// =====================================================================

import React from 'react';

export default function SolarHouse({ className = '' }) {
    return (
        <svg viewBox="0 0 400 255" role="img" aria-label="Сонячні панелі на даху будинку" className={className}>
            <path fill="#bdd4ef" opacity=".45" d="M18 176 207 96 387 167 207 250Z" /><path fill="#cce7e3" d="M22 159 190 87 373 156 203 235Z" /><path fill="#9ecac8" d="M22 159 203 235 373 156V163L203 243 22 166Z" /><path fill="#a3c9d1" d="M57 168 220 227 343 169 199 105Z" />
            <path fill="#f6fcff" d="M82 102 194 149V213L82 166Z" /><path fill="#c9dff2" d="M194 149 252 63 312 98V159L194 213Z" /><path fill="#6f8cac" d="M223 149 277 124V175L223 200Z" /><path fill="#304c68" d="M225 153 272 131V177L225 199Z" /><path fill="#9eb3cc" d="M292 126 305 120V162L292 168Z" /><path fill="#799ab4" d="M104 137 137 151V175L104 161ZM150 157 180 169V192L150 180Z" /><path fill="#e1f4ff" d="M108 142 133 153V168L108 158ZM154 162 176 171V186L154 177Z" />
            <path fill="#324e6f" d="M55 105 128 18 261 69 197 164Z" /><path fill="#506e89" d="M128 18 261 69 331 107 322 112 253 79Z" /><path fill="#284461" d="M55 105 197 164V172L55 112Z" /><path fill="#324e6f" d="M197 164 261 69 331 107V114L262 80 197 172Z" />
            <g transform="matrix(1 .398 -.72 .94 130 25)" stroke="#e4f3ff" strokeWidth="1.4">
                <path d="M0 0H123V79H0Z" fill="#125ca9" /><path fill="#2376bd" d="M0 0H60V39.5H0ZM60 39.5H123V79H60Z" /><path d="M20 0V79M40 0V79M60 0V79M81 0V79M102 0V79M0 39.5H123" />
                <path strokeWidth=".5" opacity=".48" d="M0 10H123M0 20H123M0 30H123M0 50H123M0 60H123M0 70H123M10 0V79M30 0V79M50 0V79M70 0V79M91 0V79M112 0V79" />
            </g>
            <path fill="#fff" d="M238 195 271 180 309 193 276 209Z" /><g fill="#729e95"><rect x="53" y="132" width="5" height="34" /><rect x="342" y="119" width="6" height="40" /></g>
            <path d="M31 144 55 77 77 144 55 155Z" fill="#479e89" /><path d="M55 77V155L77 144Z" fill="#2f877a" /><path d="M320 138 346 62 368 136 345 148Z" fill="#59b599" /><path d="M346 62 368 136 345 148Z" fill="#308779" /><path d="M309 153 322 101 339 153 322 162Z" fill="#398e7a" /><circle cx="313" cy="41" r="17" fill="#ffd16a" />
        </svg>
    );
}
