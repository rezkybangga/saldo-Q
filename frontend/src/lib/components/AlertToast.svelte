<script>
  import { fly, fade } from 'svelte/transition';
  import { alerts } from '../stores/alert.js';
</script>

<div class="toast-container" aria-live="polite">
  {#each $alerts as item (item.id)}
    <div
      class="toast toast-{item.type}"
      in:fly={{ x: 60, duration: 260 }}
      out:fade={{ duration: 180 }}
      role="alert"
    >
      <div class="toast-icon">
        {#if item.type === 'success'}
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
            <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
          </svg>
        {:else if item.type === 'error'}
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
            <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        {:else}
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
            <path stroke-linecap="round" stroke-linejoin="round" d="M13 16h-1v-4h-1m1-4h.01M12 20a8 8 0 100-16 8 8 0 000 16z" />
          </svg>
        {/if}
      </div>

      <div class="toast-body">
        <div class="toast-title">{item.title}</div>
        <div class="toast-message">{item.message}</div>
      </div>

      <button class="toast-close" on:click={() => alerts.remove(item.id)} aria-label="Tutup">
        &times;
      </button>

      {#if item.duration > 0}
        <div class="toast-progress" style="animation-duration: {item.duration}ms"></div>
      {/if}
    </div>
  {/each}
</div>

<style>
  .toast-container {
    position: fixed;
    top: 18px;
    right: 18px;
    z-index: 9999;
    display: flex;
    flex-direction: column;
    gap: 10px;
    max-width: 390px;
    width: calc(100vw - 36px);
    pointer-events: none;
  }

  .toast {
    position: relative;
    overflow: hidden;
    pointer-events: auto;
    display: flex;
    align-items: flex-start;
    gap: 12px;
    padding: 14px 16px;
    border-radius: 14px;
    background: #ffffff;
    box-shadow: 0 14px 36px rgba(15, 23, 42, 0.18);
    border-left: 5px solid #2563eb;
  }

  .toast-success {
    border-left-color: #16a34a;
    background: linear-gradient(135deg, #ffffff 0%, #f0fdf4 100%);
  }

  .toast-error {
    border-left-color: #dc2626;
    background: linear-gradient(135deg, #ffffff 0%, #fef2f2 100%);
  }

  .toast-info {
    border-left-color: #2563eb;
    background: linear-gradient(135deg, #ffffff 0%, #eff6ff 100%);
  }

  .toast-icon {
    width: 30px;
    height: 30px;
    border-radius: 999px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  .toast-icon svg {
    width: 17px;
    height: 17px;
  }

  .toast-success .toast-icon {
    background: #dcfce7;
    color: #15803d;
  }

  .toast-error .toast-icon {
    background: #fee2e2;
    color: #b91c1c;
  }

  .toast-info .toast-icon {
    background: #dbeafe;
    color: #1d4ed8;
  }

  .toast-body {
    flex: 1;
    min-width: 0;
  }

  .toast-title {
    font-size: 0.85rem;
    font-weight: 800;
    color: #0f172a;
    margin-bottom: 2px;
  }

  .toast-message {
    font-size: 0.82rem;
    color: #334155;
    line-height: 1.4;
    word-break: break-word;
  }

  .toast-close {
    background: transparent;
    border: none;
    color: #64748b;
    font-size: 1.25rem;
    line-height: 1;
    cursor: pointer;
    padding: 0 2px;
  }

  .toast-close:hover {
    color: #0f172a;
  }

  .toast-progress {
    position: absolute;
    left: 0;
    bottom: 0;
    height: 3px;
    width: 100%;
    transform-origin: left;
    animation: shrink linear forwards;
  }

  .toast-success .toast-progress { background: #16a34a; }
  .toast-error .toast-progress { background: #dc2626; }
  .toast-info .toast-progress { background: #2563eb; }

  @keyframes shrink {
    from { transform: scaleX(1); }
    to { transform: scaleX(0); }
  }
</style>
