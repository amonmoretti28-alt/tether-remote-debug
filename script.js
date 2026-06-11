document.addEventListener('DOMContentLoaded', () => {
  // Mobile Navigation Menu Toggle
  const burgerMenu = document.querySelector('.burger-menu');
  const navLinks = document.querySelector('.nav-links');
  
  if (burgerMenu) {
    burgerMenu.addEventListener('click', () => {
      navLinks.classList.toggle('show');
      // Toggle animation on burger lines
      const lines = burgerMenu.querySelectorAll('span');
      lines[0].style.transform = navLinks.classList.contains('show') ? 'rotate(45deg) translate(5px, 6px)' : 'none';
      lines[1].style.opacity = navLinks.classList.contains('show') ? '0' : '1';
      lines[2].style.transform = navLinks.classList.contains('show') ? 'rotate(-45deg) translate(5px, -6px)' : 'none';
    });
  }

  // CLI Command copy to clipboard
  const copyBtn = document.querySelector('.cli-copy-btn');
  const cliText = document.querySelector('.cli-text');
  
  if (copyBtn && cliText) {
    copyBtn.addEventListener('click', () => {
      navigator.clipboard.writeText(cliText.textContent.trim()).then(() => {
        const originalHTML = copyBtn.innerHTML;
        copyBtn.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="feather feather-check" style="color:var(--accent-green)"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
        setTimeout(() => {
          copyBtn.innerHTML = originalHTML;
        }, 2000);
      });
    });
  }

  // --- Pricing Frequency Toggle ---
  const billingBtns = document.querySelectorAll('.pricing-btn');
  const prices = document.querySelectorAll('.price-num');
  
  billingBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      billingBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      
      const isYearly = btn.dataset.billing === 'yearly';
      
      prices.forEach(price => {
        const hobbyPrice = price.closest('.pricing-card').querySelector('.price-title').textContent.toLowerCase().includes('hobby');
        const enterprisePrice = price.closest('.pricing-card').querySelector('.price-title').textContent.toLowerCase().includes('enterprise');
        
        if (hobbyPrice) {
          price.textContent = '$0';
        } else if (enterprisePrice) {
          price.textContent = '$99';
        } else {
          // Pro Tier
          price.textContent = isYearly ? '$12' : '$15';
        }
      });
    });
  });

  // --- Interactive Debugger Simulator System ---
  
  // DOM References
  const phoneTabs = document.querySelectorAll('.phone-tab');
  const consoleContent = document.getElementById('console-content');
  const debuggerContent = document.getElementById('debugger-content');
  const tunnelContent = document.getElementById('tunnel-content');
  
  const consoleLogsList = document.getElementById('console-logs-list');
  const terminalLogs = document.getElementById('terminal-logs');
  const stackItems = document.querySelectorAll('.stack-item');
  const codeLines = document.querySelectorAll('.code-line');
  
  const statusLabel = document.getElementById('phone-status-label');
  const statusIndicator = document.getElementById('phone-status-indicator');
  const tunnelNode = document.getElementById('node-tunnel');
  const tunnelStatusLine = document.querySelector('.tunnel-flow');
  
  // Variables Panel
  const varReqCount = document.getElementById('var-reqCount');
  const varLatency = document.getElementById('var-latency');
  const varStatus = document.getElementById('var-status');
  
  // Interactive Simulator Controls on phone
  const btnRestartServer = document.getElementById('btn-restart-server');
  const btnInjectBug = document.getElementById('btn-inject-bug');
  const btnStepOver = document.getElementById('btn-step-over');
  const btnQuickFix = document.getElementById('btn-quick-fix');
  const tunnelToggle = document.getElementById('tunnel-toggle-switch');
  const tunnelUrlElement = document.getElementById('tunnel-url-val');
  
  // Simulator State
  let currentActiveLine = 14;
  let requestCounter = 1242;
  let simulatedLatency = 14;
  let hasBug = false;
  let isTunnelActive = true;

  // Simulator tab switching
  phoneTabs.forEach(tab => {
    tab.addEventListener('click', () => {
      phoneTabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      
      const tabName = tab.dataset.tab;
      
      // Hide all panels
      consoleContent.style.display = 'none';
      debuggerContent.style.display = 'none';
      tunnelContent.style.display = 'none';
      
      // Show matching panel
      if (tabName === 'console') consoleContent.style.display = 'flex';
      if (tabName === 'debugger') debuggerContent.style.display = 'flex';
      if (tabName === 'tunnel') tunnelContent.style.display = 'flex';
    });
  });

  // Utility to append console log
  function addPhoneLog(text, type = 'info') {
    const logItem = document.createElement('div');
    logItem.className = 'log-item';
    
    let time = new Date().toLocaleTimeString().split(' ')[0];
    let typeClass = '';
    if (type === 'success') typeClass = 'term-success';
    if (type === 'warn') typeClass = 'term-warn';
    if (type === 'error') typeClass = 'term-error';
    if (type === 'info') typeClass = 'term-info';
    
    logItem.innerHTML = `<span style="color: var(--text-tertiary)">[${time}]</span> <span class="${typeClass}">${text}</span>`;
    consoleLogsList.appendChild(logItem);
    consoleLogsList.scrollTop = consoleLogsList.scrollHeight;
  }

  // Utility to append workstation terminal log
  function addWorkstationLog(text, type = 'info') {
    const logItem = document.createElement('div');
    logItem.className = 'terminal-line';
    
    let typeClass = '';
    if (type === 'success') typeClass = 'term-success';
    if (type === 'warn') typeClass = 'term-warn';
    if (type === 'error') typeClass = 'term-error';
    
    logItem.innerHTML = `<span class="${typeClass}">$ ${text}</span>`;
    terminalLogs.appendChild(logItem);
    terminalLogs.scrollTop = terminalLogs.scrollHeight;
  }

  // Toggle Highlight Line in Code Mockup
  function highlightLine(lineNum) {
    codeLines.forEach(line => {
      line.classList.remove('line-highlight');
    });
    
    const targetLine = document.getElementById(`line-${lineNum}`);
    if (targetLine) {
      targetLine.classList.add('line-highlight');
      // Scroll workspace viewport slightly if needed (mocked editor-content scroll)
      targetLine.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }

  // Reset/Restart server action
  if (btnRestartServer) {
    btnRestartServer.addEventListener('click', () => {
      btnRestartServer.textContent = 'Syncing...';
      btnRestartServer.style.pointerEvents = 'none';
      
      addPhoneLog('Restart command sent to PC...', 'warn');
      addWorkstationLog('stopping vite development server...', 'warn');
      
      setTimeout(() => {
        addWorkstationLog('starting server on local interface...', 'info');
        addWorkstationLog('re-scanning workspace index files...', 'info');
        
        setTimeout(() => {
          btnRestartServer.textContent = 'Restart Server';
          btnRestartServer.style.pointerEvents = 'all';
          
          if (hasBug) {
            addWorkstationLog('Vite server restarted with failure! uncaught crash.', 'error');
            addPhoneLog('Sync completed. Workstation reported compilation error.', 'error');
          } else {
            addWorkstationLog('Vite v5.2.11 ready in 238ms. HMR active.', 'success');
            addPhoneLog('Connection synced successfully! Code clean.', 'success');
            highlightLine(14);
            currentActiveLine = 14;
          }
        }, 600);
      }, 500);
    });
  }

  // Step debugger controls
  if (btnStepOver) {
    btnStepOver.addEventListener('click', () => {
      if (hasBug) {
        addPhoneLog('Step failed: Process paused on exception (Line 18). Fix code first.', 'error');
        return;
      }
      
      // Cycle through mockup lines: 14 -> 15 -> 17 -> 19 -> 21 -> 22 -> 14
      if (currentActiveLine === 14) currentActiveLine = 15;
      else if (currentActiveLine === 15) currentActiveLine = 17;
      else if (currentActiveLine === 17) currentActiveLine = 19;
      else if (currentActiveLine === 19) currentActiveLine = 21;
      else if (currentActiveLine === 21) currentActiveLine = 22;
      else currentActiveLine = 14;
      
      highlightLine(currentActiveLine);
      
      // Update variables values dynamically based on current debugger step
      requestCounter += 1;
      simulatedLatency = Math.floor(Math.random() * 12) + 8;
      
      varReqCount.textContent = requestCounter;
      varLatency.textContent = `${simulatedLatency}ms`;
      varStatus.textContent = `"active_line_${currentActiveLine}"`;
      
      addPhoneLog(`Stepped to line ${currentActiveLine}. Variables synchronized.`, 'info');
      addWorkstationLog(`debugger step: paused on line ${currentActiveLine}`, 'success');
    });
  }

  // Inject Bug Simulation
  if (btnInjectBug) {
    btnInjectBug.addEventListener('click', () => {
      if (hasBug) return;
      hasBug = true;
      btnInjectBug.style.display = 'none';
      btnQuickFix.style.display = 'inline-block';
      
      // Modify line 18 in IDE Mockup
      const badLineCode = document.querySelector('#line-18 .line-code');
      if (badLineCode) {
        badLineCode.innerHTML = `<span class="c-key">const</span> dbConn = <span class="c-func">connect</span>(<span class="c-str">"invalid_db_conn_str"</span>); <span class="c-com">// ERROR!</span>`;
      }
      
      highlightLine(18);
      currentActiveLine = 18;
      
      // Update phone status
      statusLabel.textContent = 'CRITICAL CRASH';
      statusIndicator.style.backgroundColor = '#ff5f56';
      statusIndicator.classList.remove('pulsing');
      
      // Variable updates
      varStatus.textContent = `"database_connect_failure"`;
      varLatency.textContent = 'timeout';
      
      // Appending Logs
      addWorkstationLog('FATAL: Connection string parse exception on db connection client.', 'error');
      addWorkstationLog('at DatabaseClient.connect (db.js:45)', 'error');
      addWorkstationLog('at processTicksAndRejections (node:internal/process/task_queues:95)', 'error');
      
      addPhoneLog('Stack trace detected! Exception: DatabaseConnectionError', 'error');
      addPhoneLog('Variable var dbConn evaluated to: null', 'error');
      
      // Select debugger tab to show stack trace info to user
      const dbgTab = document.querySelector('[data-tab="debugger"]');
      if (dbgTab) dbgTab.click();
      
      // Active line indicator on phone debug UI
      stackItems.forEach(item => item.classList.remove('active'));
      const topStackItem = document.querySelector('.stack-item:first-child');
      if (topStackItem) {
        topStackItem.classList.add('active');
        topStackItem.querySelector('.term-success').textContent = 'db.js:45';
      }
    });
  }

  // Quick Fix Simulation
  if (btnQuickFix) {
    btnQuickFix.addEventListener('click', () => {
      if (!hasBug) return;
      
      btnQuickFix.textContent = 'Applying...';
      btnQuickFix.style.pointerEvents = 'none';
      
      setTimeout(() => {
        hasBug = false;
        btnQuickFix.style.display = 'none';
        btnInjectBug.style.display = 'inline-block';
        btnQuickFix.textContent = 'Apply Patch';
        btnQuickFix.style.pointerEvents = 'all';
        
        // Restore line 18 in IDE Mockup
        const badLineCode = document.querySelector('#line-18 .line-code');
        if (badLineCode) {
          badLineCode.innerHTML = `<span class="c-key">const</span> dbConn = <span class="c-func">connect</span>(process.env.DATABASE_URL);`;
        }
        
        // Reset status
        statusLabel.textContent = 'LIVE WORKSTATION';
        statusIndicator.style.backgroundColor = 'var(--accent-green)';
        statusIndicator.classList.add('pulsing');
        
        // Variables panel restored
        varStatus.textContent = `"active_session"`;
        varLatency.textContent = '12ms';
        
        addWorkstationLog('Applying mobile code patch to index.js:18...', 'info');
        addWorkstationLog('Successfully patched. Reloading module client...', 'success');
        addWorkstationLog('Vite hot module replacement completed.', 'success');
        
        addPhoneLog('Code patches pushed and deployed. Server clean.', 'success');
        
        highlightLine(14);
        currentActiveLine = 14;
        
        // Return stack indicators back to default
        stackItems.forEach(item => item.classList.remove('active'));
        const topStackItem = document.querySelector('.stack-item:first-child');
        if (topStackItem) {
          topStackItem.querySelector('.term-success').textContent = 'index.js:14';
        }
        
        // Go back to Console tab
        const consTab = document.querySelector('[data-tab="console"]');
        if (consTab) consTab.click();
      }, 800);
    });
  }

  // Tunnel toggle switch control
  if (tunnelToggle) {
    tunnelToggle.addEventListener('change', () => {
      isTunnelActive = tunnelToggle.checked;
      
      if (isTunnelActive) {
        tunnelNode.classList.add('active-purple');
        tunnelStatusLine.style.animationPlayState = 'running';
        tunnelUrlElement.textContent = 'https://tether.run/y9a8df';
        addPhoneLog('Cloud proxy tunnel created. https://tether.run/y9a8df ready.', 'success');
        addWorkstationLog('tunnel online: created remote websocket proxy server', 'info');
      } else {
        tunnelNode.classList.remove('active-purple');
        tunnelStatusLine.style.animationPlayState = 'paused';
        tunnelUrlElement.textContent = 'Tunnel Offline';
        addPhoneLog('Cloud proxy tunnel disconnected. Running localhost-only.', 'warn');
        addWorkstationLog('tunnel offline: closed remote proxy socket links', 'warn');
      }
    });
  }

  // Node visualization click event for visual feedback
  const nodes = document.querySelectorAll('.node');
  nodes.forEach(node => {
    node.addEventListener('click', () => {
      const nodeName = node.textContent.trim();
      node.style.transform = 'scale(1.1)';
      setTimeout(() => {
        node.style.transform = 'none';
      }, 200);
      
      addPhoneLog(`Pinged proxy link: ${nodeName} connection healthy (0.5ms)`, 'info');
    });
  });
  
  // Set default highlight line on page load
  highlightLine(14);
});
