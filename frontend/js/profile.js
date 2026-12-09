/**
 * User Profile controller (profile.html).
 */

document.addEventListener("DOMContentLoaded", async () => {
  const currentUser = await requireAuth();
  if (!currentUser) return;

  await initNavbar(currentUser, "profile");

  const requestedId = getQueryParam("id");
  const targetUserId = requestedId ? Number(requestedId) : currentUser.id;
  const isOwnProfile = targetUserId === currentUser.id;

  let viewedUser = null;
  const postsContainer = document.getElementById("profile-posts-container");

  function renderProfileDetails(user) {
    viewedUser = user;
    document.title = `${user.full_name} — SOCIAL`;

    setAvatarElement(document.getElementById("profile-avatar"), user);
    document.getElementById("profile-full-name").textContent = user.full_name;
    document.getElementById("profile-username-badge").textContent = `@${user.username}`;
    document.getElementById("profile-admin-badge").classList.toggle("hidden", !user.is_admin);
    document.getElementById("profile-headline").textContent = `${user.job_title} at ${user.department}`;
    document.getElementById("profile-bio").textContent =
      user.bio || (isOwnProfile ? "Add a short bio so colleagues know what you work on." : "No bio added yet.");
    document.getElementById("profile-email").textContent = user.email;
    document.getElementById("profile-joined").textContent = `Joined ${formatDate(user.created_at)}`;
    document.getElementById("profile-followers-count").textContent = String(user.followers_count);
    document.getElementById("profile-following-count").textContent = String(user.following_count);
    document.getElementById("profile-posts-count").textContent = String(user.posts_count);

    document.getElementById("about-department").textContent = user.department;
    document.getElementById("about-title").textContent = user.job_title;
    document.getElementById("about-status").innerHTML = user.is_active
      ? `<span class="badge badge-success">Active</span>`
      : `<span class="badge badge-danger">Deactivated</span>`;

    const uploadLabel = document.getElementById("avatar-upload-label");
    uploadLabel.classList.toggle("hidden", !isOwnProfile);

    const actionArea = document.getElementById("profile-action-area");
    if (isOwnProfile) {
      actionArea.innerHTML = `<button id="open-edit-profile-btn" type="button" class="btn btn-secondary">Edit Profile</button>`;
      document.getElementById("open-edit-profile-btn").addEventListener("click", openEditModal);
    } else {
      actionArea.innerHTML = `
        <button id="profile-follow-btn" type="button" class="btn ${user.is_following ? "btn-secondary" : "btn-primary"}">
          ${user.is_following ? "Following" : "Follow"}
        </button>
      `;
      document.getElementById("profile-follow-btn").addEventListener("click", handleFollowToggle);
    }
  }

  async function loadProfile() {
    try {
      const user = await SocialAPI.getUserProfile(targetUserId);
      renderProfileDetails(user);
    } catch (err) {
      document.querySelector(".page-container").innerHTML = `
        <div class="card">
          <div class="empty-state">
            <h3>Profile unavailable</h3>
            <p>${escapeHtml(err.message)}</p>
            <div style="margin-top: 16px;">
              <a href="index.html" class="btn btn-primary">Back to Feed</a>
            </div>
          </div>
        </div>
      `;
    }
  }

  async function loadProfilePosts() {
    postsContainer.innerHTML = `<div class="card"><div class="empty-state">Loading posts...</div></div>`;
    try {
      const posts = await SocialAPI.getUserPosts(targetUserId, 0, 30);
      if (posts.length === 0) {
        postsContainer.innerHTML = `
          <div class="card">
            <div class="empty-state">
              <h3>No posts yet</h3>
              <p>${isOwnProfile ? "Share your first update from the Home Feed!" : "This colleague has not posted yet."}</p>
            </div>
          </div>
        `;
      } else {
        postsContainer.innerHTML = posts.map((p) => renderPostCard(p, currentUser)).join("");
      }
    } catch (err) {
      postsContainer.innerHTML = `<div class="card"><div class="empty-state"><h3>Failed to load posts</h3><p>${escapeHtml(err.message)}</p></div></div>`;
    }
  }

  async function handleFollowToggle() {
    const btn = document.getElementById("profile-follow-btn");
    btn.disabled = true;
    try {
      const res = await SocialAPI.toggleFollow(targetUserId);
      btn.textContent = res.following ? "Following" : "Follow";
      btn.className = `btn ${res.following ? "btn-secondary" : "btn-primary"}`;
      document.getElementById("profile-followers-count").textContent = String(res.followers_count);
      showToast(res.following ? `Now following ${viewedUser.full_name}` : `Unfollowed ${viewedUser.full_name}`, "success");
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      btn.disabled = false;
    }
  }

  // Avatar Upload
  const avatarInput = document.getElementById("avatar-file-input");
  avatarInput.addEventListener("change", async () => {
    const file = avatarInput.files[0];
    if (!file) return;
    try {
      const updated = await SocialAPI.uploadAvatar(file);
      updateStoredUser(updated);
      renderProfileDetails(updated);
      await initNavbar(updated, "profile");
      await loadProfilePosts();
      showToast("Profile photo updated.", "success");
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      avatarInput.value = "";
    }
  });

  // Edit Profile Modal
  const editModal = document.getElementById("edit-profile-modal");
  const editForm = document.getElementById("edit-profile-form");

  function openEditModal() {
    if (!viewedUser) return;
    document.getElementById("edit-full-name").value = viewedUser.full_name;
    document.getElementById("edit-department").value = viewedUser.department;
    document.getElementById("edit-job-title").value = viewedUser.job_title;
    document.getElementById("edit-bio").value = viewedUser.bio || "";
    editModal.classList.remove("hidden");
  }

  function closeEditModal() {
    editModal.classList.add("hidden");
  }

  document.getElementById("close-edit-modal").addEventListener("click", closeEditModal);
  document.getElementById("cancel-edit-modal").addEventListener("click", closeEditModal);

  editForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = {
      full_name: document.getElementById("edit-full-name").value.trim(),
      department: document.getElementById("edit-department").value.trim(),
      job_title: document.getElementById("edit-job-title").value.trim(),
      bio: document.getElementById("edit-bio").value.trim(),
    };

    try {
      const updated = await SocialAPI.updateMyProfile(payload);
      updateStoredUser(updated);
      renderProfileDetails(updated);
      await initNavbar(updated, "profile");
      closeEditModal();
      showToast("Profile updated.", "success");
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  // Followers / Following Modal
  const connectionsModal = document.getElementById("connections-modal");
  const connectionsTitle = document.getElementById("connections-modal-title");
  const connectionsBody = document.getElementById("connections-modal-body");

  async function openConnectionsModal(mode) {
    connectionsTitle.textContent = mode === "followers" ? "Followers" : "Following";
    connectionsBody.innerHTML = `<div class="empty-state">Loading...</div>`;
    connectionsModal.classList.remove("hidden");

    try {
      const users =
        mode === "followers"
          ? await SocialAPI.getFollowers(targetUserId)
          : await SocialAPI.getFollowing(targetUserId);

      if (users.length === 0) {
        connectionsBody.innerHTML = `<div class="empty-state">No ${mode} yet.</div>`;
        return;
      }

      connectionsBody.innerHTML = users
        .map(
          (u) => `
            <a href="profile.html?id=${u.id}" class="person-row">
              <div class="person-info">
                ${renderAvatarHtml(u, "avatar-sm")}
                <div class="person-meta">
                  <span class="person-name">${escapeHtml(u.full_name)}</span>
                  <span class="person-sub">@${escapeHtml(u.username)} &bull; ${escapeHtml(u.job_title)}</span>
                </div>
              </div>
              <span class="badge badge-neutral">${escapeHtml(u.department)}</span>
            </a>
          `
        )
        .join("");
    } catch (err) {
      connectionsBody.innerHTML = `<div class="empty-state">${escapeHtml(err.message)}</div>`;
    }
  }

  document.getElementById("show-followers-btn").addEventListener("click", () => openConnectionsModal("followers"));
  document.getElementById("show-following-btn").addEventListener("click", () => openConnectionsModal("following"));
  document
    .getElementById("close-connections-modal")
    .addEventListener("click", () => connectionsModal.classList.add("hidden"));

  bindPostInteractions(postsContainer, currentUser, async () => {
    await loadProfile();
  });

  await Promise.all([loadProfile(), loadProfilePosts()]);
});
