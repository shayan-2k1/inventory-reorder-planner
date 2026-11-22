<script setup lang="ts">
import { ref } from 'vue'
import { COMPANY } from '../data'
import { db, DEMO_PASSWORD, DEMO_USERS, TOKEN_KEY } from '../store'
import { signIn, type User } from '../lib/auth'

const emit = defineEmits<{ signedIn: [user: User] }>()
const email = ref('')
const password = ref('')
const error = ref<string | null>(null)
const busy = ref(false)

async function submit() {
  error.value = null
  if (!email.value.trim() || !password.value) {
    error.value = 'Enter your email and password.'
    return
  }
  busy.value = true
  try {
    emit('signedIn', await signIn(db, TOKEN_KEY, email.value, password.value))
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    busy.value = false
  }
}
function use(u: (typeof DEMO_USERS)[number]) {
  email.value = u.email
  password.value = u.password
  error.value = null
}
</script>

<template>
  <div class="login">
    <section class="login-card">
      <div class="brand on-light">
        <svg viewBox="0 0 32 32" width="34" height="34" aria-hidden="true">
          <rect width="32" height="32" rx="8" fill="#3b3896" />
          <path d="M9 22V12l7-4 7 4v10" fill="none" stroke="#f4f3fb" stroke-width="2.4" stroke-linejoin="round" />
          <path d="M13 22v-5h6v5" fill="none" stroke="#e0a83a" stroke-width="2.4" stroke-linejoin="round" />
        </svg>
        <div>
          <strong>Restock</strong>
          <span>{{ COMPANY.name }}</span>
        </div>
      </div>
      <h1>Sign in</h1>
      <form novalidate @submit.prevent="submit">
        <label class="field">
          <span>Email</span>
          <input v-model="email" type="email" autocomplete="username" />
        </label>
        <label class="field">
          <span>Password</span>
          <input v-model="password" type="password" autocomplete="current-password" />
        </label>
        <p v-if="error" class="form-error" role="alert">{{ error }}</p>
        <button class="btn primary wide" :disabled="busy">{{ busy ? 'Signing in…' : 'Sign in' }}</button>
      </form>
    </section>

    <aside class="demo-accounts" aria-label="Demo accounts">
      <h2>Demo accounts</h2>
      <p class="muted">Each role can do different things. All use the password <code>{{ DEMO_PASSWORD }}</code>.</p>
      <ul>
        <li v-for="u in DEMO_USERS" :key="u.email">
          <button type="button" class="acct" @click="use(u)">
            <span class="acct-top">
              <strong>{{ u.role }}</strong>
              <span>{{ u.name }}</span>
            </span>
            <span class="acct-email">{{ u.email }}</span>
            <span class="acct-blurb">{{ u.blurb }}</span>
          </button>
        </li>
      </ul>
      <p class="muted small">Clicking an account fills in the form. Passwords are stored as salted PBKDF2 hashes in the app's SQLite database.</p>
    </aside>
  </div>
</template>
