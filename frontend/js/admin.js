/**
 * Admin Dashboard controller (admin.html).
 */

document.addEventListener("DOMContentLoaded", async () => {
  const currentUser = await requireAuth();
  if (!currentUser) return;

  await initNavbar(currentUser, "admin");

  const deniedBox = document.getElementById("admin-access-denied");
  const dashboardContent = document.getElementById("admin-dashboard-content");

  if (!currentUser.is_admin) {
    deniedBox.classList.remove("hidden");
    return;
  }

  dashboardContent.classList.remove("hidden");

  const usersTbody = document.getElementById("admin-users-tbody");
  const postsTbody = document.getElementById("admin-posts-tbody");
  const userSearchInput = document.getElementById("admin-user-search");

  async function loadStats() {
    const stats = await SocialAPI.getAdminStats();
    document.getElementById("stat-total-users").textContent = String(stats.total_users);
    document.getElementById("stat-active-users").textContent = String(stats.active_users);
    document.getElementById("stat-admin-users").textContent = String(stats.admin_users);
    document.getElementById("stat-total-posts").textContent = String(stats.total_posts);
    document.getElementById("stat-total-comments").textContent = String(stats.total_comments);
    document.getElementById("stat-total-likes").textContent = String(stats.total_likes);
  }

  async function loadUsers(query = "") {
    const users = await SocialAPI.getAdminUsers(query);
    if (users.length === 0) {
      usersTbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color: var(--text-muted);">No matching users found.</td></tr>`;
      return;
    }

    usersTbody.innerHTML = users
      .map((u) => {
        const isSelf = u.id === currentUser.id;
        return `
          <tr data-user-id="${u.id}">
            <td>
              <a href="profile.html?id=${u.id}" class="person-info">
                ${renderAvatarHtml(u, "avatar-sm")}
                <div class="person-meta">
                  <span class="person-name">${escapeHtml(u.full_name)}</span>
                  <span class="person-sub">@${escapeHtml(u.username)}</span>
                </div>
              </a>
            </td>
            <td>${escapeHtml(u.email)}</td>
            <td>
              <div style="font-weight: 600;">${escapeHtml(u.department)}</div>
              <div style="font-size: 0.78rem; color: var(--text-muted);">${escapeHtml(u.job_title)}</div>
            </td>
            <td>
              ${
                u.is_admin
                  ? `<span class="badge badge-primary">Admin</span>`
                  : `<span class="badge badge-neutral">Member</span>`
              }
            </td>
            <td>
              ${
                u.is_active
                  ? `<span class="badge badge-success">Active</span>`
                  : `<span class="badge badge-danger">Deactivated</span>`
              }
            </td>
            <td>
              ${
                isSelf
                  ? `<span class="badge badge-neutral">Current Admin</span>`
                  : `<div class="table-actions">
                       <button
                         type="button"
                         class="btn btn-secondary btn-xs toggle-admin-btn"
                         data-user-id="${u.id}"
                         data-next-admin="${!u.is_admin}"
                       >${u.is_admin ? "Demote" : "Make Admin"}</button>
                       <button
                         type="button"
                         class="btn btn-secondary btn-xs toggle-active-btn"
                         data-user-id="${u.id}"
                         data-next-active="${!u.is_active}"
                       >${u.is_active ? "Deactivate" : "Activate"}</button>
                       <button
                         type="button"
                         class="btn btn-danger btn-xs delete-user-btn"
                         data-user-id="${u.id}"
                         data-username="${escapeHtml(u.username)}"
                       >Delete</button>
                     </div>`
              }
            </td>
          </tr>
        `;
      })
      .join("");
  }

  async function loadPosts() {
    const posts = await SocialAPI.getAdminPosts(50);
    if (posts.length === 0) {
      postsTbody.innerHTML = `<tr><td colspan="5" style="text-align:center; color: var(--text-muted);">No posts on the platform yet.</td></tr>`;
      return;
    }

    postsTbody.innerHTML = posts
      .map((p) => {
        const preview = p.content.length > 110 ? `${p.content.slice(0, 110)}...` : p.content;
        return `
          <tr>
            <td>
              <a href="profile.html?id=${p.author.id}" class="person-info">
                ${renderAvatarHtml(p.author, "avatar-sm")}
                <div class="person-meta">
                  <span class="person-name">${escapeHtml(p.author.full_name)}</span>
                  <span class="person-sub">@${escapeHtml(p.author.username)}</span>
                </div>
              </a>
            </td>
            <td style="max-width: 340px;">
              <div>${escapeHtml(preview)}</div>
              ${p.image_url ? `<span class="badge badge-neutral" style="margin-top: 4px;">Includes Image</span>` : ""}
            </td>
            <td>${p.likes_count} likes &bull; ${p.comments_count} comments</td>
            <td>${escapeHtml(formatRelativeTime(p.created_at))}</td>
            <td>
              <div class="table-actions">
                <a href="index.html?post=${p.id}" class="btn btn-secondary btn-xs">View</a>
                <button type="button" class="btn btn-danger btn-xs admin-delete-post-btn" data-post-id="${p.id}">Delete</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join("");
  }

  async function refreshAll() {
    try {
      await Promise.all([loadStats(), loadUsers(userSearchInput.value), loadPosts()]);
    } catch (err) {
      showToast(err.message, "error");
    }
  }

  // Tab Switching
  const usersPanel = document.getElementById("admin-users-panel");
  const postsPanel = document.getElementById("admin-posts-panel");

  document.querySelectorAll("[data-admin-tab]").forEach((tabBtn) => {
    tabBtn.addEventListener("click", () => {
      document.querySelectorAll("[data-admin-tab]").forEach((b) => b.classList.remove("active"));
      tabBtn.classList.add("active");
      const target = tabBtn.getAttribute("data-admin-tab");
      usersPanel.classList.toggle("hidden", target !== "users");
      postsPanel.classList.toggle("hidden", target !== "posts");
    });
  });

  userSearchInput.addEventListener(
    "input",
    debounce((e) => loadUsers(e.target.value), 250)
  );

  document.getElementById("admin-refresh-btn").addEventListener("click", refreshAll);

  usersTbody.addEventListener("click", async (event) => {
    const adminBtn = event.target.closest(".toggle-admin-btn");
    if (adminBtn) {
      const userId = Number(adminBtn.getAttribute("data-user-id"));
      const nextAdmin = adminBtn.getAttribute("data-next-admin") === "true";
      try {
        await SocialAPI.updateAdminUser(userId, { is_admin: nextAdmin });
        await refreshAll();
        showToast("User role updated.", "success");
      } catch (err) {
        showToast(err.message, "error");
      }
      return;
    }

    const activeBtn = event.target.closest(".toggle-active-btn");
    if (activeBtn) {
      const userId = Number(activeBtn.getAttribute("data-user-id"));
      const nextActive = activeBtn.getAttribute("data-next-active") === "true";
      try {
        await SocialAPI.updateAdminUser(userId, { is_active: nextActive });
        await refreshAll();
        showToast(nextActive ? "User activated." : "User deactivated.", "success");
      } catch (err) {
        showToast(err.message, "error");
      }
      return;
    }

    const delBtn = event.target.closest(".delete-user-btn");
    if (delBtn) {
      const userId = Number(delBtn.getAttribute("data-user-id"));
      const username = delBtn.getAttribute("data-username");
      if (!window.confirm(`Permanently delete user '@${username}' and all of their posts?`)) return;
      try {
        await SocialAPI.deleteAdminUser(userId);
        await refreshAll();
        showToast(`User '@${username}' deleted.`, "success");
      } catch (err) {
        showToast(err.message, "error");
      }
    }
  });

  postsTbody.addEventListener("click", async (event) => {
    const delPostBtn = event.target.closest(".admin-delete-post-btn");
    if (!delPostBtn) return;
    const postId = Number(delPostBtn.getAttribute("data-post-id"));
    if (!window.confirm("Remove this post as administrator?")) return;
    try {
      await SocialAPI.deleteAdminPost(postId);
      await refreshAll();
      showToast("Post removed.", "success");
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  await refreshAll();
});
